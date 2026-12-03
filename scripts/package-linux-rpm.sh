#!/usr/bin/env bash
set -euo pipefail

version="${1:?Indica la versión}"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
deb="$(realpath "${2:?Indica la ruta al DEB oficial}")"
output="$(realpath -m "${3:?Indica la ruta del RPM de salida}")"
license="$(realpath "$(dirname "$0")/../LICENSE")"
name="$(dpkg-deb -f "$deb" Package)"
[[ "$name" =~ ^[a-z][a-z0-9-]*$ ]]
[[ "$(dpkg-deb -f "$deb" Version)" == "$version" ]]
[[ "$(dpkg-deb -f "$deb" Architecture)" == amd64 ]]
stage="$(mktemp -d)"
trap 'rm -rf -- "$stage"' EXIT

ln -s "$deb" "$stage/application.deb"
cp "$license" "$stage/LICENSE"
cat > "$stage/application.spec" <<SPEC
%global debug_package %{nil}
%global __os_install_post %{nil}
Name: $name
Version: $version
Release: 1
Summary: Aplicación de escritorio de Ivory37
License: MIT
BuildArch: x86_64
AutoReqProv: no
Requires: glibc, glib2, gtk3, alsa-lib, cairo, cups-libs, dbus-libs, expat, libdrm
Requires: libgbm.so.1()(64bit), libatk-bridge-2.0.so.0()(64bit), libatk-1.0.so.0()(64bit)
Requires: nspr, nss, pango, libX11, libxcb, libXcomposite, libXdamage, libXext, libXfixes, libxkbcommon, libXrandr

%description
Aplicación de escritorio de Ivory37.

%install
dpkg-deb -x %{_topdir}/application.deb "%{buildroot}"
install -Dm644 %{_topdir}/LICENSE "%{buildroot}/usr/share/licenses/$name/LICENSE"

%files
%defattr(-,root,root,-)
%license /usr/share/licenses/$name/LICENSE
/opt/$name
%attr(4755,root,root) /opt/$name/chrome-sandbox
/usr/bin/$name
/usr/share/applications/$name.desktop
/usr/share/icons/hicolor/512x512/apps/*.png
SPEC
rpmbuild -bb --define "_topdir $stage" "$stage/application.spec"
rpm="$stage/RPMS/x86_64/$name-$version-1.x86_64.rpm"
[[ "$(rpm -qp --qf '%{NAME} %{VERSION} %{ARCH}' "$rpm")" == "$name $version x86_64" ]]
rpm -qplv "$rpm" | awk -v sandbox="/opt/$name/chrome-sandbox" '$1 == "-rwsr-xr-x" && $NF == sandbox {found=1} END {exit !found}'
install -m 644 "$rpm" "$output"
