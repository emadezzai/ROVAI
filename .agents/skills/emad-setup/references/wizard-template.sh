#!/usr/bin/env bash
# Interactive Human Setup Wizard Template (merged from wizard skill)
# Used by emad-setup when external human-only steps (3rd-party API keys, OAuth dashboards, cloud secrets) are required.
set -euo pipefail

TOTAL_STAGES=1
CURRENT_STAGE=0
ENV_FILE=".env"

stage() {
  CURRENT_STAGE=$((CURRENT_STAGE + 1))
  clear || true
  printf "\n========================================================\n"
  printf " Stage %d of %d: %s\n" "$CURRENT_STAGE" "$TOTAL_STAGES" "$1"
  printf "========================================================\n\n"
}

say() { printf "%s\n" "$1"; }
step() { printf "  -> %s\n" "$1"; }

open_url() {
  local url="$1"
  printf "\nOpening: %s\n" "$url"
  if command -v open >/dev/null 2>&1; then open "$url"
  elif command -v xdg-open >/dev/null 2>&1; then xdg-open "$url"
  elif command -v wslview >/dev/null 2>&1; then wslview "$url"
  fi
}

ask() {
  local prompt="$1" var_name="$2" val=""
  read -r -p "$prompt: " val
  printf -v "$var_name" "%s" "$val"
}

ask_secret() {
  local prompt="$1" var_name="$2" val=""
  read -r -s -p "$prompt (hidden): " val
  printf "\n"
  printf -v "$var_name" "%s" "$val"
}

write_env() {
  local key="$1" val="$2"
  touch "$ENV_FILE"
  if grep -q "^${key}=" "$ENV_FILE"; then
    grep -v "^${key}=" "$ENV_FILE" > "${ENV_FILE}.tmp" && mv "${ENV_FILE}.tmp" "$ENV_FILE"
  fi
  printf "%s=%s\n" "$key" "$val" >> "$ENV_FILE"
  printf "Saved %s to %s\n" "$key" "$ENV_FILE"
}

confirm() {
  local reply=""
  read -r -p "${1:-Continue?} [y/N]: " reply
  [[ "$reply" =~ ^[Yy]$ ]]
}

# --- STAGES ---
# Replace below with dependency-ordered human setup stages when needed.
stage "Example External Credential Setup"
say "Configure external credentials required by the project."
step "Copy the API key from your provider dashboard."
# ask_secret "Enter API_KEY" API_KEY
# write_env "API_KEY" "$API_KEY"

