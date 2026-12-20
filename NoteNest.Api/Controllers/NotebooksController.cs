using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NoteNest.Application.Contracts;
using NoteNest.Domain.Entities;
using NoteNest.Infrastructure.Data;

namespace NoteNest.Api.Controllers;

[Route("api/notebooks")]
public class NotebooksController : ApiControllerBase
{
    private readonly AppDbContext _db;

    public NotebooksController(AppDbContext db) => _db = db;

    [HttpGet]
    public async Task<IEnumerable<NotebookDto>> List()
    {
        var userId = UserId;
        var notebooks = await _db.Notebooks
            .Where(n => n.UserId == userId)
            .OrderByDescending(n => n.IsDefault).ThenBy(n => n.Name)
            .ToListAsync();

        return notebooks.Select(n => new NotebookDto(n.Id, n.Name, n.IsDefault));
    }

    [HttpPost]
    public async Task<ActionResult<NotebookDto>> Create(NotebookRequest request)
    {
        var notebook = new Notebook { UserId = UserId, Name = request.Name.Trim() };
        _db.Notebooks.Add(notebook);
        await _db.SaveChangesAsync();

        return StatusCode(StatusCodes.Status201Created,
            new NotebookDto(notebook.Id, notebook.Name, notebook.IsDefault));
    }

    [HttpDelete("{id:guid}")]
    public async Task<IActionResult> Delete(Guid id)
    {
        var userId = UserId;
        var notebook = await _db.Notebooks.FirstOrDefaultAsync(n => n.Id == id && n.UserId == userId);
        if (notebook is null) return NotFound();
        if (notebook.IsDefault)
            return Problem(title: "The default notebook cannot be deleted.", statusCode: StatusCodes.Status400BadRequest);

        var notes = await _db.Notes.Where(n => n.NotebookId == id && n.UserId == userId).ToListAsync();
        foreach (var note in notes) note.NotebookId = null;

        _db.Notebooks.Remove(notebook);
        await _db.SaveChangesAsync();
        return NoContent();
    }
}
