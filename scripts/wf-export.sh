#!/usr/bin/env sh
# Exporta los workflows del n8n LOCAL a workflows/*.json (formato limpio para git).
# Corre esto DESPUES de editar/probar workflows en tu n8n local, antes de commitear.
# Uso: scripts/wf-export.sh
set -e
C="${N8N_CONTAINER:-asistente-tecnicos-independientes-n8n-1}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$ROOT/workflows"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

docker exec "$C" sh -c 'rm -rf /tmp/exp && mkdir -p /tmp/exp && n8n export:workflow --all --separate --output=/tmp/exp >/dev/null'
docker cp "$C":/tmp/exp/. "$TMP/"

# Campos volatiles de n8n que solo ensucian el diff de git (no afectan al import).
DEL='del(.updatedAt,.createdAt,.versionId,.versionCounter,.versionMetadata,.activeVersionId,.triggerCount,.shared,.pinData,.isArchived,.staticData,.meta,.homeProject,.scopes,.usedCredentials,.ownedBy,.sharedWithProjects)'

for f in "$TMP"/*.json; do
  id="$(jq -r '.id' "$f")"
  # Nombres legibles para los workflows conocidos; el resto usa slug del nombre.
  case "$id" in
    dYhk1bGHFcMMY13Y) name=whatsapp-template ;;
    0E3Stp9QEAHWrHSg) name=onboarding-alta-webhook ;;
    ErrW0rkflowTel01) name=error-workflow-telegram ;;
    ConectarFaseC001) name=conectar ;;
    *) name="$(jq -r '.name' "$f" | tr '[:upper:]' '[:lower:]' | tr ' ' '-' | tr -cd 'a-z0-9-')" ;;
  esac
  jq -S "$DEL" "$f" > "$OUT/$name.json"
  echo "exportado  workflows/$name.json   (id=$id)"
done
