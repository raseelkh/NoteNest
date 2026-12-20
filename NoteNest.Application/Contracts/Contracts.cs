using System.ComponentModel.DataAnnotations;

namespace NoteNest.Application.Contracts;

public record RegisterRequest(
    [Required, EmailAddress, StringLength(256)] string Email,
    [Required, StringLength(128, MinimumLength = 8)] string Password,
    [Required, StringLength(100)] string DisplayName);

public record LoginRequest(
    [Required, StringLength(256)] string Email,
    [Required, StringLength(128)] string Password);

public record UserDto(Guid Id, string Email, string DisplayName);
public record AuthResponse(string AccessToken, UserDto User);

public record NoteRequest(
    [Required, StringLength(200)] string Title,
    [StringLength(100_000)] string? Content,
    Guid? NotebookId,
    bool IsPinned,
    bool IsArchived,
    List<string>? Tags);

public record NoteDto(
    Guid Id, string Title, string Content, Guid? NotebookId, bool IsPinned, bool IsArchived,
    DateTime CreatedAt, DateTime UpdatedAt, IReadOnlyList<string> Tags);

public record NotebookRequest([Required, StringLength(100)] string Name);
public record NotebookDto(Guid Id, string Name, bool IsDefault);
