using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NoteNest.Application.Contracts;
using NoteNest.Application.Notes;
using NoteNest.Domain.Entities;
using NoteNest.Infrastructure.Data;

namespace NoteNest.Api.Controllers;

[Route("api/notes")]
public class NotesController : ApiControllerBase
{
    private readonly AppDbContext _db;

    public NotesController(AppDbContext db) => _db = db;

    [HttpGet]
    public async Task<IEnumerable<NoteDto>> List(
        [FromQuery] string? search, [FromQuery] Guid? notebookId, [FromQuery] bool archived = false)
    {
        var userId = UserId;
        var query = _db.Notes
            .Include(n => n.NoteTags).ThenInclude(nt => nt.Tag)
            .Where(n => n.UserId == userId && n.IsArchived == archived);

        if (notebookId is not null) query = query.Where(n => n.NotebookId == notebookId);

        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim();
            var tag = term.ToLowerInvariant();
            query = query.Where(n => n.Title.Contains(term) || n.Content.Contains(term)
                                     || n.NoteTags.Any(nt => nt.Tag.Name.Contains(tag)));
        }

        var notes = await query
            .OrderByDescending(n => n.IsPinned).ThenByDescending(n => n.UpdatedAt)
            .ToListAsync();

        return notes.Select(ToDto);
    }

    [HttpPost]
    public async Task<ActionResult<NoteDto>> Create(NoteRequest request)
    {
        if (!await OwnsNotebook(request.NotebookId)) return UnknownNotebook();

        var note = new Note { UserId = UserId };
        _db.Notes.Add(note);
        await Apply(note, request);
        await _db.SaveChangesAsync();

        return StatusCode(StatusCodes.Status201Created, ToDto(note));
    }

    [HttpPut("{id:guid}")]
    public async Task<ActionResult<NoteDto>> Update(Guid id, NoteRequest request)
    {
        var note = await Find(id);
        if (note is null) return NotFound();
        if (!await OwnsNotebook(request.NotebookId)) return UnknownNotebook();

        await Apply(note, request);
        await _db.SaveChangesAsync();

        return ToDto(note);
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        var note = await Find(id);
        if (note is null) return NotFound();

        _db.Notes.Remove(note);
        await _db.SaveChangesAsync();
        return NoContent();
    }

    private Task<Note?> Find(Guid id)
    {
        var userId = UserId;
        return _db.Notes
            .Include(n => n.NoteTags).ThenInclude(nt => nt.Tag)
            .FirstOrDefaultAsync(n => n.Id == id && n.UserId == userId);
    }

    private async Task<bool> OwnsNotebook(Guid? notebookId)
    {
        var userId = UserId;
        return notebookId is null ||
               await _db.Notebooks.AnyAsync(n => n.Id == notebookId && n.UserId == userId);
    }

    private ActionResult UnknownNotebook() =>
        Problem(title: "That notebook does not exist.", statusCode: StatusCodes.Status400BadRequest);

    private async Task Apply(Note note, NoteRequest request)
    {
        note.Title = request.Title.Trim();
        note.Content = request.Content ?? string.Empty;
        note.NotebookId = request.NotebookId;
        note.IsPinned = request.IsPinned;
        note.IsArchived = request.IsArchived;
        note.UpdatedAt = DateTime.UtcNow;

        var userId = note.UserId;
        var wanted = TagNames.Normalize(request.Tags);

        foreach (var link in note.NoteTags.Where(nt => !wanted.Contains(nt.Tag.Name)).ToList())
        {
            note.NoteTags.Remove(link);
            _db.NoteTags.Remove(link);
        }

        var missing = wanted.Except(note.NoteTags.Select(nt => nt.Tag.Name)).ToList();
        if (missing.Count == 0) return;

        var existing = await _db.Tags.Where(t => t.UserId == userId && missing.Contains(t.Name)).ToListAsync();

        foreach (var name in missing)
        {
            var tag = existing.FirstOrDefault(t => t.Name == name);
            if (tag is null)
            {
                tag = new Tag { UserId = userId, Name = name };
                _db.Tags.Add(tag);
            }
            var link = new NoteTag { NoteId = note.Id, TagId = tag.Id, Note = note, Tag = tag };
            _db.NoteTags.Add(link);
            if (!note.NoteTags.Contains(link)) note.NoteTags.Add(link);
        }
    }

    private static NoteDto ToDto(Note n) => new(
        n.Id, n.Title, n.Content, n.NotebookId, n.IsPinned, n.IsArchived,
        DateTime.SpecifyKind(n.CreatedAt, DateTimeKind.Utc),
        DateTime.SpecifyKind(n.UpdatedAt, DateTimeKind.Utc),
        n.NoteTags.Select(nt => nt.Tag.Name).OrderBy(t => t).ToList());
}
