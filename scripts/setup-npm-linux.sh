#!/bin/bash
# Instala um npm Linux user-local (sem sudo), para uso em WSL quando o npm do
# PATH é o npm do Windows (que não consegue executar scripts no filesystem WSL).
# Requer o Node Linux nativo (/usr/bin/node).
set -euo pipefail

NPM_VERSION="12.2.3"
NPM_HOME="$HOME/.local/lib/npm-standalone"
BIN_DIR="$HOME/.local/bin"

mkdir -p "$NPM_HOME" "$BIN_DIR"

if [ ! -f "$NPM_HOME/bin/npm-cli.js" ]; then
  echo "Baixando npm $NPM_VERSION..."
  curl -fsSL "https://registry.npmjs.org/npm/-/npm-$NPM_VERSION.tgz" -o /tmp/npm-$NPM_VERSION.tgz
  tar -xzf "/tmp/npm-$NPM_VERSION.tgz" -C "$NPM_HOME" --strip-components=1
  rm -f "/tmp/npm-$NPM_VERSION.tgz"
fi

# Shims em ~/.local/bin (precedem o PATH do Windows em shells de login do WSL)
cat > "$BIN_DIR/npm" <<EOF
#!/bin/sh
exec node "$NPM_HOME/bin/npm-cli.js" "\$@"
EOF
cat > "$BIN_DIR/npx" <<EOF
#!/bin/sh
exec node "$NPM_HOME/bin/npm-cli.js" exec -- "\$@"
EOF
chmod +x "$BIN_DIR/npm" "$BIN_DIR/npx"

echo "npm Linux instalado:"
PATH="$BIN_DIR:$PATH" npm --version
