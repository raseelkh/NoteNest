namespace NoteNest.Domain.Entities;

public class Notebook
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid UserId { get; set; }
    public string Name { get; set; } = string.Empty;
    public bool IsDefault { get; set; }

    public User User { get; set; } = null!;
    public ICollection<Note> Notes { get; set; } = new List<Note>();
}