using Microsoft.EntityFrameworkCore;
using NoteNest.Domain.Entities;

namespace NoteNest.Infrastructure.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options) : base(options) { }

    public DbSet<User> Users => Set<User>();
    public DbSet<Note> Notes => Set<Note>();
    public DbSet<Notebook> Notebooks => Set<Notebook>();
    public DbSet<Tag> Tags => Set<Tag>();
    public DbSet<NoteTag> NoteTags => Set<NoteTag>();
    public DbSet<RefreshToken> RefreshTokens => Set<RefreshToken>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.Entity<User>(e =>
        {
            e.HasIndex(u => u.Email).IsUnique();
            e.Property(u => u.Email).HasMaxLength(256).IsRequired();
            e.Property(u => u.DisplayName).HasMaxLength(100);
        });

        b.Entity<Note>(e =>
        {
            e.Property(n => n.Title).HasMaxLength(200).IsRequired();
            e.HasIndex(n => new { n.UserId, n.UpdatedAt });

            e.HasOne(n => n.User).WithMany(u => u.Notes)
             .HasForeignKey(n => n.UserId).OnDelete(DeleteBehavior.Cascade);

            // Deleting a notebook must not delete its notes
            e.HasOne(n => n.Notebook).WithMany(nb => nb.Notes)
             .HasForeignKey(n => n.NotebookId).OnDelete(DeleteBehavior.SetNull);
        });

        b.Entity<Notebook>(e =>
        {
            e.Property(nb => nb.Name).HasMaxLength(100).IsRequired();
            e.HasOne(nb => nb.User).WithMany(u => u.Notebooks)
             .HasForeignKey(nb => nb.UserId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<Tag>(e =>
        {
            e.Property(t => t.Name).HasMaxLength(50).IsRequired();
            e.HasIndex(t => new { t.UserId, t.Name }).IsUnique();
            e.HasOne(t => t.User).WithMany(u => u.Tags)
             .HasForeignKey(t => t.UserId).OnDelete(DeleteBehavior.Restrict);
        });

        b.Entity<NoteTag>(e =>
        {
            e.HasKey(nt => new { nt.NoteId, nt.TagId });
            e.HasOne(nt => nt.Note).WithMany(n => n.NoteTags)
             .HasForeignKey(nt => nt.NoteId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(nt => nt.Tag).WithMany(t => t.NoteTags)
             .HasForeignKey(nt => nt.TagId).OnDelete(DeleteBehavior.Cascade);
        });

        b.Entity<RefreshToken>(e =>
        {
            e.HasIndex(r => r.Token).IsUnique();
            e.Property(r => r.Token).HasMaxLength(200).IsRequired();
            e.Ignore(r => r.IsExpired);
            e.Ignore(r => r.IsRevoked);
            e.Ignore(r => r.IsActive);
            e.HasOne(r => r.User).WithMany(u => u.RefreshTokens)
             .HasForeignKey(r => r.UserId).OnDelete(DeleteBehavior.Cascade);
        });
    }
}