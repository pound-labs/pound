# API Reference

All API endpoints accept and return JSON unless otherwise noted. Authentication is via API key in the `Authorization` header.

## Authentication

```
Authorization: Bearer <your-api-key>
```

## Endpoints

### GET /skills/popular

Returns the top 20 public skills sorted by fetch count. No authentication required.

```
{
  "skills": [
    {
      "slug": "username/skill-name",
      "name": "Skill Name",
      "username": "username",
      "description": "Short description",
      "fetchCount": 42
    }
  ]
}
```

### GET /skills?q=query

Semantic search across public and your own skills. Requires authentication.

```
{
  "results": [
    {
      "slug": "username/skill-name",
      "name": "Skill Name",
      "username": "username",
      "description": "Short description",
      "similarity": 0.87
    }
  ]
}
```

### GET /skills/:slug

Fetch a skill's content by slug. Returns raw Markdown. Requires authentication.

### GET /skills/mine

List your own skills. Requires authentication. Optional `?filter=public|private`.

### POST /skills/create

Create a new skill. Requires authentication. Body: `{ slug, name, content, description, isPublic }`.

### POST /signup/start

Begin the signup flow. Returns a verification token.

### POST /signup/complete

Complete signup and receive your API key.
