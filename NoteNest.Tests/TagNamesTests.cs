using NoteNest.Application.Notes;

namespace NoteNest.Tests;

public class TagNamesTests
{
    [Fact]
    public void Normalize_trims_lowercases_and_removes_duplicates()
    {
        var result = TagNames.Normalize(new[] { " Work ", "work", "", null, "Ideas" });

        Assert.Equal(new[] { "work", "ideas" }, result);
    }

    [Fact]
    public void Normalize_limits_length_and_count()
    {
        var names = Enumerable.Range(0, 30).Select(i => $"{i:00}" + new string('x', 60));

        var result = TagNames.Normalize(names);

        Assert.Equal(TagNames.MaxPerNote, result.Count);
        Assert.All(result, n => Assert.Equal(TagNames.MaxLength, n.Length));
    }
}
