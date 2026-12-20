namespace NoteNest.Application.Notes;

public static class TagNames
{
    public const int MaxLength = 50;
    public const int MaxPerNote = 20;

    /// <summary>Trims, lower-cases and de-duplicates tag names, dropping empty ones.</summary>
    public static List<string> Normalize(IEnumerable<string?>? names) =>
        (names ?? Enumerable.Empty<string?>())
            .Select(n => (n ?? string.Empty).Trim().ToLowerInvariant())
            .Where(n => n.Length > 0)
            .Select(n => n.Length > MaxLength ? n[..MaxLength].TrimEnd() : n)
            .Distinct()
            .Take(MaxPerNote)
            .ToList();
}
