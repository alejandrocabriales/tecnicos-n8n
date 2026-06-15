#!/usr/bin/env sh
# Importa workflows/*.json al n8n LOCAL (para dejar local = git).
# Util al clonar el repo o para resincronizar tu local con lo versionado.
# Uso: scripts/wf-import.sh
set -e
C="${N8N_CONTAINER:-asistente-tecnicos-independientes-n8n-1}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

docker exec "$C" sh -c 'rm -rf /tmp/imp && mkdir -p /tmp/imp'
for f in "$ROOT"/workflows/*.json; do docker cp "$f" "$C":/tmp/imp/; done
docker exec "$C" n8n import:workflow --separate --input=/tmp/imp

echo
echo "Importado. El import deja los workflows INACTIVOS."
echo "Para activar uno:  docker exec $C n8n publish:workflow --id=<id>  &&  docker restart $C"
echo "(o actívalos desde la UI en http://localhost:5678)"
