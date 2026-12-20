using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using NoteNest.Api.Auth;
using NoteNest.Application.Contracts;
using NoteNest.Domain.Entities;
using NoteNest.Infrastructure.Data;

namespace NoteNest.Api.Controllers;

[ApiController]
[AllowAnonymous]
[Route("api/auth")]
public class AuthController : ControllerBase
{
    private const string CookieName = "notenest_refresh";
    private static readonly TimeSpan RefreshLifetime = TimeSpan.FromDays(14);

    private readonly AppDbContext _db;
    private readonly TokenService _tokens;
    private readonly IPasswordHasher<User> _hasher;
    private readonly IWebHostEnvironment _env;

    public AuthController(AppDbContext db, TokenService tokens, IPasswordHasher<User> hasher, IWebHostEnvironment env)
    {
        _db = db;
        _tokens = tokens;
        _hasher = hasher;
        _env = env;
    }

    [HttpPost("register")]
    [EnableRateLimiting("auth")]
    public async Task<ActionResult<AuthResponse>> Register(RegisterRequest request)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        if (await _db.Users.AnyAsync(u => u.Email == email))
            return Problem(title: "That email is already registered.", statusCode: StatusCodes.Status409Conflict);

        var user = new User { Email = email, DisplayName = request.DisplayName.Trim() };
        user.PasswordHash = _hasher.HashPassword(user, request.Password);
        _db.Users.Add(user);
        _db.Notebooks.Add(new Notebook { UserId = user.Id, Name = "My notes", IsDefault = true });

        return await SignIn(user);
    }

    [HttpPost("login")]
    [EnableRateLimiting("auth")]
    public async Task<ActionResult<AuthResponse>> Login(LoginRequest request)
    {
        var email = request.Email.Trim().ToLowerInvariant();
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Email == email);

        if (user is null ||
            _hasher.VerifyHashedPassword(user, user.PasswordHash, request.Password) == PasswordVerificationResult.Failed)
            return Problem(title: "Wrong email or password.", statusCode: StatusCodes.Status401Unauthorized);

        return await SignIn(user);
    }

    [HttpPost("refresh")]
    public async Task<ActionResult<AuthResponse>> Refresh()
    {
        if (!Request.Cookies.TryGetValue(CookieName, out var raw)) return Unauthorized();

        var hash = TokenService.Hash(raw!);
        var current = await _db.RefreshTokens.FirstOrDefaultAsync(t => t.Token == hash);
        if (current is null) return Unauthorized();

        if (!current.IsActive)
        {
            // A rotated token being replayed suggests theft: end every session for this user.
            if (current.ReplacedByToken is not null)
            {
                var sessions = await _db.RefreshTokens
                    .Where(t => t.UserId == current.UserId && t.RevokedAt == null).ToListAsync();
                foreach (var session in sessions) session.RevokedAt = DateTime.UtcNow;
                await _db.SaveChangesAsync();
            }
            return Unauthorized();
        }

        var user = await _db.Users.FirstAsync(u => u.Id == current.UserId);
        return await SignIn(user, current);
    }

    [HttpPost("logout")]
    public async Task<IActionResult> Logout()
    {
        if (Request.Cookies.TryGetValue(CookieName, out var raw))
        {
            var hash = TokenService.Hash(raw!);
            var token = await _db.RefreshTokens.FirstOrDefaultAsync(t => t.Token == hash);
            if (token is not null)
            {
                token.RevokedAt ??= DateTime.UtcNow;
                await _db.SaveChangesAsync();
            }
        }

        Response.Cookies.Delete(CookieName, CookieSettings());
        return NoContent();
    }

    private async Task<ActionResult<AuthResponse>> SignIn(User user, RefreshToken? replaced = null)
    {
        var raw = TokenService.CreateRefreshToken();
        var token = new RefreshToken
        {
            UserId = user.Id,
            Token = TokenService.Hash(raw),
            ExpiresAt = DateTime.UtcNow.Add(RefreshLifetime)
        };
        _db.RefreshTokens.Add(token);

        if (replaced is not null)
        {
            replaced.RevokedAt = DateTime.UtcNow;
            replaced.ReplacedByToken = token.Token;
        }

        await _db.SaveChangesAsync();

        var cookie = CookieSettings();
        cookie.Expires = token.ExpiresAt;
        Response.Cookies.Append(CookieName, raw, cookie);

        return new AuthResponse(_tokens.CreateAccessToken(user), new UserDto(user.Id, user.Email, user.DisplayName));
    }

    private CookieOptions CookieSettings() => new()
    {
        HttpOnly = true,
        Secure = !_env.IsDevelopment(),
        SameSite = SameSiteMode.Strict,
        Path = "/api/auth"
    };
}
