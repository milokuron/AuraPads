# AuraPads

![AuraPads con Festival Nova](docs/imagenes/01-mesa-de-pads.png)

[Español](#español) · [English](#english) · [Descargas / Downloads](../../releases)

## Español

AuraPads es una mesa local de efectos de sonido para eventos, transmisiones y ensayos. Crea mesas y pads, asigna atajos y dispara sonidos en modo Exclusivo o Superpuesto. La biblioteca permite importar audio o video, recortar, preescuchar y exportar WAV.

- **Windows x64.** Descarga el archivo RAR de [Releases](../../releases), extrae toda la carpeta y abre `AuraPads.cmd`. Incluye el runtime. Usa [127.0.0.1:4173](http://127.0.0.1:4173/) con el mismo perfil de navegador en cada sesión.
- **Android.** Descarga el APK en [Releases](../../releases), ábrelo desde Archivos e instálalo si Android permite instalar desde ese origen. Abre el icono de AuraPads. La aplicación incluye los recursos web para arrancar sin Internet ni un PC.
- **Biblioteca inicial vacía.** Importa tus propios archivos. Para trasladar una biblioteca, exporta el respaldo ZIP desde **Configuración → Respaldos** y restáuralo en el destino. La biblioteca se guarda localmente en cada dispositivo.

[Manual de uso en español](docs/manual-usuario.md)

## English

AuraPads is a local soundboard for live events, broadcasts, and rehearsals. Create boards and pads, assign keyboard shortcuts, and trigger sounds in Exclusive or Layered mode. Import audio or video, trim and preview clips, and export WAV files.

- **Windows x64.** Download the RAR from [Releases](../../releases), extract the whole folder, and run `AuraPads.cmd`. The runtime is included. Reuse the same browser profile at [127.0.0.1:4173](http://127.0.0.1:4173/).
- **Android.** Download the APK from [Releases](../../releases). Open it in Files and install it if your device allows installation from that source. Launch AuraPads from its own icon. The app bundles its web assets to start offline without a PC.
- **Empty library on first launch.** Import your own media. To move an existing library, export a ZIP backup from **Settings → Backups** and restore it on the destination. Library data stays on each device. The application interface is currently in Spanish.

## Capturas / Screenshots

| Biblioteca / Library | Editor / Clip editor | Móvil / Mobile layout |
| --- | --- | --- |
| ![Biblioteca con sonidos sintéticos](docs/imagenes/06-biblioteca.png) | ![Editor de recortes](docs/imagenes/07-editor-de-recortes.png) | ![Mesa de pads a ancho móvil](docs/imagenes/10-movil-mesa.png) |

Las capturas muestran sonidos sintéticos. / Screenshots use synthetic sounds.

## Código / Source

**TypeScript** · React · Vite · Web Audio · IndexedDB · CSS · Java en Android / Java on Android

Con Node.js 24 y pnpm 11 / With Node.js 24 and pnpm 11

```sh
pnpm install --frozen-lockfile
pnpm test
pnpm build
pnpm start
```

Para compilar Android, consulta [Distribución](docs/distribucion.md). / See [Distribution](docs/distribucion.md) for Android builds.
