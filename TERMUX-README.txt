MIKO 1.0.4 — TERMUX PROJECT ARCHIVE

This archive contains the final committed Miko source, including the
logo-matched animated mascot and avatar. It does not contain node_modules,
.git, build output, environment files, database files, or rejected .rej files.

To run in Termux:

  pkg install nodejs
  mkdir -p ~/miko-termux
  tar -xzf ~/Downloads/miko-termux.tar.gz -C ~/miko-termux
  cd ~/miko-termux/miko-termux
  npm ci
  npm run dev -- --host 0.0.0.0

Open the URL printed by Vite. If ~/miko-termux already exists with other
files, move or rename it before extracting so nothing is overwritten.
