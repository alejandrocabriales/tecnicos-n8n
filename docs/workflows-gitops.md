# Workflows: git es la fuente de verdad

Los workflows de n8n viven en `workflows/*.json` y se versionan en git.
**Regla de oro: NO editar workflows directo en producción.** Se edita en local, se commitea, y el deploy los publica.

## Ciclo de trabajo

1. **Editar/probar en local** (`http://localhost:5678`).
2. **Exportar a git:**
   ```sh
   sh scripts/wf-export.sh
   ```
   (vuelca el n8n local a `workflows/*.json`, ya normalizado para diffs limpios)
3. **Commit + push a `main`.**
4. El workflow de GitHub `deploy.yml` entra por SSH al server y:
   - `git pull`
   - `docker compose up -d --build`
   - `n8n import:workflow` desde `/workflows` (montado desde el repo)
   - reactiva cada workflow (`publish:workflow`) + restart

## Sincronizar tu local con git (al clonar o resetear)

```sh
sh scripts/wf-import.sh
```

## Credenciales (importante)

Los workflows referencian credenciales **por id**, no guardan secretos en el JSON.
La credencial Postgres usa el id `m4DAdb0LFdO4YxDV` (`Postgres-Neo-Database`).
Ese id **debe existir igual en local y en prod** para que las referencias resuelvan.
La conexión real (host/usuario/clave) se configura por entorno dentro de cada n8n;
los secretos NO van a git.

El resto de tokens (WhatsApp, Telegram, OpenRouter, VERIFY_TOKEN) se leen por `$env.*`
desde el `.env`, no son credenciales de n8n.
