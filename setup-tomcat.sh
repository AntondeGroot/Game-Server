#!/bin/bash
set -e

# Shared Tomcat for the games that deploy as a WAR. Each game drops <name>.war into
# /var/lib/tomcat<N>/webapps and is served at /<name>; nginx forwards /<name>/ without stripping it.
# Standalone so it can run on a live Pi: unlike setup-pi.sh it never rewrites the nginx site file.
#
# Usage: [TOMCAT_VERSION=11] [JAVA_VERSION=25] [TOMCAT_PORT=8090] ./setup-tomcat.sh [target]
#   TOMCAT_VERSION  major version; installs the distro package tomcat<N> (default 11: Spring Boot 4
#                   needs Servlet 6.1, which starts at Tomcat 11; Boot 3 apps run on it too)
#   JAVA_VERSION    JDK Tomcat runs on; must match what the apps are compiled for (default 25)
#   TOMCAT_PORT     localhost port nginx proxies to (default 8090)
# Re-running with a newer TOMCAT_VERSION upgrades in place: the old tomcat<N> is stopped and disabled
# (not removed), and its WARs are copied into the new webapps directory.

TARGET="${1:-my-pi}"
SSH="ssh -i ~/.ssh/pi_deploy_key $TARGET"

TOMCAT_VERSION="${TOMCAT_VERSION:-11}"
JAVA_VERSION="${JAVA_VERSION:-25}"
# 80, 4100 and 8080/8081 (PhotoKeeper blue/green) are taken; 4200/4300 were standalone Keezen/Qwixx.
TOMCAT_PORT="${TOMCAT_PORT:-8090}"

TOMCAT="tomcat$TOMCAT_VERSION"
CONF_DIR="/etc/$TOMCAT"
WEBAPPS="/var/lib/$TOMCAT/webapps"

ARCH=$($SSH "dpkg --print-architecture")
JAVA_HOME_DIR="/usr/lib/jvm/java-$JAVA_VERSION-openjdk-$ARCH"

echo "🔎 Checking that $TOMCAT and Java $JAVA_VERSION are available..."
$SSH "sudo apt-get update -qq"
if ! $SSH "apt-cache show $TOMCAT > /dev/null 2>&1"; then
  echo "❌ The distro has no '$TOMCAT' package. Available: $($SSH "apt-cache pkgnames tomcat | grep -E '^tomcat[0-9]+$' | sort -V | tr '\n' ' '")"
  exit 1
fi
if ! $SSH "test -x $JAVA_HOME_DIR/bin/java"; then
  echo "❌ No JDK at $JAVA_HOME_DIR. Install openjdk-$JAVA_VERSION-jdk-headless or set JAVA_VERSION."
  exit 1
fi

echo "📦 Installing $TOMCAT..."
# Ubuntu's security mirror is several servers, and one can briefly lack a package its index already
# lists: a 404 that apt's own retries don't get past. A new try may reach another server. If none
# has it but a version of $TOMCAT is installed, keep that one: the apps only need a Tomcat, not its
# newest release.
INSTALL_TRIES=3
for try in $(seq 1 $INSTALL_TRIES); do
  if $SSH "sudo apt-get install -y --no-install-recommends $TOMCAT"; then
    break
  fi
  if [ "$try" -lt "$INSTALL_TRIES" ]; then
    echo "⏳ Download failed; trying again in 15 seconds ($try of $INSTALL_TRIES)..."
    sleep 15
  elif INSTALLED=$($SSH "dpkg-query -W -f='\${Status} \${Version}' $TOMCAT 2>/dev/null" | awk '/install ok installed/ {print $NF}') \
      && [ -n "$INSTALLED" ]; then
    echo "⚠️  Could not upgrade $TOMCAT; carrying on with the installed $INSTALLED. Run this again later to upgrade."
  else
    echo "❌ Could not install $TOMCAT. Ubuntu's mirror may be mid-update: try again in a while."
    exit 1
  fi
done

# Any other installed tomcat<N> would fight over the port, so retire it and carry its apps over.
OLD_TOMCATS=$($SSH "systemctl list-unit-files 'tomcat*.service' --no-legend | awk '{print \$1}' \
  | sed 's/\.service$//' | grep -E '^tomcat[0-9]+$' | grep -vx '$TOMCAT' || true")
for OLD in $OLD_TOMCATS; do
  echo "♻️  Retiring $OLD and copying its WARs to $WEBAPPS..."
  $SSH "sudo systemctl disable --now $OLD && \
        for war in /var/lib/$OLD/webapps/*.war; do \
          [ -e \"\$war\" ] && sudo install -o tomcat -g tomcat -m 644 \"\$war\" $WEBAPPS/; \
        done; true"
done

echo "⚙️  Binding Tomcat to localhost:$TOMCAT_PORT..."
# Only nginx should reach it. Disabling the shutdown port is safe: systemd stops Tomcat by signal.
# Matches any port, so re-running with a different TOMCAT_PORT also works.
$SSH "sudo sed -i -E \
        -e 's|<Connector port=\"[0-9]+\"( address=\"127\.0\.0\.1\")?|<Connector port=\"$TOMCAT_PORT\" address=\"127.0.0.1\"|' \
        -e 's|<Server port=\"8005\"|<Server port=\"-1\"|' \
        $CONF_DIR/server.xml && \
      sudo grep -q 'port=\"$TOMCAT_PORT\" address=\"127.0.0.1\"' $CONF_DIR/server.xml"

echo "⚙️  Configuring the Tomcat JVM..."
# Pin the JDK the apps are compiled for rather than let Tomcat pick whatever it finds.
# Heap and metaspace are shared by every deployed app (Keezen + Qwixx ran in ~525 MB as two JVMs).
$SSH "sudo tee /etc/default/$TOMCAT > /dev/null << 'EOF'
JAVA_HOME=$JAVA_HOME_DIR
JAVA_OPTS=\"-Djava.awt.headless=true -Xmx384m -XX:MaxMetaspaceSize=256m -XX:+UseSerialGC -XX:+ExitOnOutOfMemoryError\"
EOF"
$SSH "sudo mkdir -p /etc/systemd/system/$TOMCAT.service.d && \
      sudo tee /etc/systemd/system/$TOMCAT.service.d/restart.conf > /dev/null << 'EOF'
[Service]
Restart=on-failure
EOF"

$SSH "sudo systemctl daemon-reload && sudo systemctl enable $TOMCAT && sudo systemctl restart $TOMCAT"

# The game room reads each game's log unit from games.yaml; point its Pi copy at this Tomcat.
# Takes effect on the game room's next restart (restarting it now would drop every open room).
$SSH "[ ! -f /opt/gameroom/games.yaml ] || sudo sed -i -E 's/tomcat[0-9]+\.service/$TOMCAT.service/g' /opt/gameroom/games.yaml"

echo "✅ $TOMCAT is running on 127.0.0.1:$TOMCAT_PORT. Apps deploy into $WEBAPPS."
