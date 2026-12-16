#!/bin/bash
set -e

# Asks how the games on the Pi should run, and stores the answer in /opt/gameroom/runtime: one word
# for the whole Pi, read by every game's deploy.
#   jvm     the games run on Java: quick to build, but each needs a lot of memory
#   native  the games run as native images: far less memory, so they fit on a Pi with 1 GB of RAM.
#           A native image is built on the computer that deploys, never on the Pi: building one
#           takes about 3.4 GB of RAM and several minutes.
# setup-pi.sh runs this; run it on its own to change the choice. The next deploy of each game
# installs the build that matches.
#
# Usage: [RUNTIME=jvm|native] ./choose-runtime.sh [target]   (default: my-pi)
#   RUNTIME   the answer, without asking. Without a terminal to ask in, the current choice is kept,
#             or on a first run the one that suits the Pi's RAM is taken.

TARGET="${1:-my-pi}"
SSH="ssh -i $HOME/.ssh/pi_deploy_key $TARGET"
RUNTIME_FILE=/opt/gameroom/runtime
# Below this much RAM, the games only fit as native images.
NATIVE_BELOW_MB=2048

if [[ -n "$RUNTIME" && "$RUNTIME" != jvm && "$RUNTIME" != native ]]; then
  echo "❌ RUNTIME must be jvm or native, not '$RUNTIME'."
  exit 1
fi

# The Pi's RAM in MB, and its current choice (empty on a first run).
read -r ram_mb current < <($SSH "echo \$(( \$(awk '/^MemTotal:/ {print \$2}' /proc/meminfo) / 1024 )) \$(cat $RUNTIME_FILE 2>/dev/null)")
if [ "$ram_mb" -lt "$NATIVE_BELOW_MB" ]; then recommended=native; else recommended=jvm; fi

# " (current)" and " (recommended)" after an option, where they apply.
labels_for() {
  local labels=""
  [ "$1" = "$current" ] && labels+=" (current)"
  [ "$1" = "$recommended" ] && labels+=" (recommended)"
  echo "$labels"
}

# Shows the two options and prints the one picked. Enter keeps the current choice, or on a first run
# takes the recommended one.
ask_runtime() {
  local default="${current:-$recommended}" default_number=1 answer ram_gb
  [ "$default" = native ] && default_number=2
  ram_gb=$(awk -v mb="$ram_mb" 'BEGIN { printf "%.1f", mb / 1024 }')
  {
    echo ""
    echo "How should the games run on this Pi? It has $ram_gb GB of RAM."
    echo ""
    echo "  1) Standard$(labels_for jvm)"
    echo "     Quick to build, but every game needs a lot of memory."
    echo "     For a Pi with 2 GB of RAM or more. (Runs the games on Java: jvm.)"
    echo ""
    echo "  2) Low memory$(labels_for native)"
    echo "     Every game needs far less memory, so they all fit on a Pi with 1 GB of RAM."
    echo "     Each deploy takes several minutes longer: the games are built on this computer."
    echo "     (Builds the games as native images: native.)"
    echo ""
  } >&2
  while true; do
    read -r -p "Choose 1 or 2 [$default_number]: " answer
    case "${answer:-$default_number}" in
      1) echo jvm; return ;;
      2) echo native; return ;;
    esac
    echo "Please type 1 or 2." >&2
  done
}

if [ -n "$RUNTIME" ]; then
  choice="$RUNTIME"
elif [ -t 0 ]; then
  choice=$(ask_runtime)
else
  choice="${current:-$recommended}"
fi

$SSH "echo $choice | sudo tee $RUNTIME_FILE > /dev/null"
if [ "$choice" = "$current" ]; then
  echo "   The games keep running as $choice."
else
  echo "   The games now run as $choice; each game's next deploy installs the matching build."
fi
