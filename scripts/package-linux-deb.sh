#!/usr/bin/env bash
set -euo pipefail

version="${1:?Indica la versión}"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
image="$(realpath "${2:?Indica la ruta al AppImage oficial}")"
output="$(realpath -m "${3:?Indica la ruta de salida del paquete}")"
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT
cd "$stage"
"$image" --appimage-extract >/dev/null

mkdir -p package/DEBIAN package/opt/gestion-clientes package/usr/bin package/usr/share/applications package/usr/share/icons/hicolor/512x512/apps
find squashfs-root -mindepth 1 -maxdepth 1 ! -name AppRun ! -name usr ! -name '*.desktop' ! -name '*.png' ! -name .DirIcon -exec cp -a -t package/opt/gestion-clientes {} +
find package -type d -exec chmod 755 {} +
chmod 4755 package/opt/gestion-clientes/chrome-sandbox
install -m 644 squashfs-root/gestion-clientes.png package/usr/share/icons/hicolor/512x512/apps/
sed -e 's@^Exec=.*@Exec=/usr/bin/gestion-clientes@' -e '/^X-AppImage-Version=/d' squashfs-root/gestion-clientes.desktop > package/usr/share/applications/gestion-clientes.desktop
chmod 644 package/usr/share/applications/gestion-clientes.desktop
ln -s /opt/gestion-clientes/gestion-clientes package/usr/bin/gestion-clientes
cat > package/DEBIAN/control <<CONTROL
Package: gestion-clientes
Version: $version
Section: office
Priority: optional
Architecture: amd64
Maintainer: Ivory37goku
Depends: libasound2t64 | libasound2, libatk1.0-0t64 | libatk1.0-0, libatk-bridge2.0-0t64 | libatk-bridge2.0-0, libc6, libcairo2, libcups2t64 | libcups2, libdbus-1-3, libdrm2, libexpat1, libgbm1, libglib2.0-0t64 | libglib2.0-0, libgtk-3-0t64 | libgtk-3-0, libnspr4, libnss3, libpango-1.0-0, libx11-6, libxcb1, libxcomposite1, libxdamage1, libxext6, libxfixes3, libxkbcommon0, libxrandr2
Description: Gestión de clientes, obras y presupuestos
 Gestión Clientes ayuda a organizar contactos, obras, tareas y facturas.
CONTROL
dpkg-deb --root-owner-group -Zxz -z2 --build package "$output"
test "$(dpkg-deb -f "$output" Version)" = "$version"
