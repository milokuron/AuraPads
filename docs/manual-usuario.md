# Manual de AuraPads

## 1. Abre tu consola

Para una instalación nueva, instala Node.js 24 LTS y pnpm. Desde la carpeta del proyecto, ejecuta:

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

En Chrome, abre [127.0.0.1:4173](http://127.0.0.1:4173/). En Windows, tras compilar, también puedes abrir `AuraPads.cmd`. Usa siempre el mismo perfil de Chrome y la misma dirección para acceder a la biblioteca guardada.

**Pads** abre las mesas de operación. **Biblioteca** reúne archivos y fragmentos. **Configuración** reúne opciones de reproducción y respaldos. En móvil, los tres destinos están en **Menú principal**.

![Mesa de Pads con las mesas Reacciones, Cortinas y Señales, y la navegación principal](imagenes/01-mesa-de-pads.png)

En **Pads**, pulsa **Buscar sonidos** o **Añadir panel** desde la barra de operación. Para pausar o cambiar la aurora, abre el selector del patrón en el extremo derecho del encabezado. Las capturas ilustran una compilación anterior con sonidos sintéticos.

<details>
<summary>Ver cómo se abre la navegación y el panel en móvil</summary>

![Menú principal abierto en una pantalla de 375 píxeles](imagenes/09-movil-navegacion.png)

Pulsa **Menú principal** para cambiar de vista.

![Configuración lateral de una mesa en una pantalla de 375 píxeles](imagenes/10-movil-mesa.png)

En Pads, pulsa **⋯ → Configurar mesa**. El panel lateral muestra Mesa y Atajos. En la barra inferior sigue disponible **Detener todo**.

</details>

## 2. Importa, etiqueta y recorta

1. Abre **Biblioteca** y pulsa **Importar archivos**, junto al contador con la carpeta. Selecciona tus archivos y pulsa **Ir a la biblioteca** al finalizar.
2. En la fila de un sonido, abre **Más acciones → Editar**. En **Etiquetas**, escribe para encontrar una existente o usa **Crear «…»** para añadir una nueva. Pulsa **Guardar cambios**.
3. Usa los encabezados para ordenar y filtrar. **Etiquetas** filtra por etiqueta y **Acciones** ofrece **Solo favoritos**. Usa la estrella de la fila para añadir o quitar un favorito.

![Biblioteca con el contador y el botón Importar archivos en el encabezado](imagenes/06-biblioteca.png)

En Biblioteca, **Importar archivos** abre el selector de audio o video. Al volver, el contador y la lista incluyen los archivos que se incorporaron.

4. Pulsa las tijeras **Recortar** en la fila. Selecciona un tramo en la forma de onda o pulsa **Añadir región** y ajusta **Inicio** y **Fin** con **Aplicar tiempos**.
5. Escribe el nombre del fragmento y usa **Preescuchar** para comprobarlo. **Guardar fragmentos** añade a la Biblioteca las regiones marcadas. **Guardar borrador** conserva las regiones para continuar más tarde.

![Editor de fragmentos con la forma de onda, una región seleccionada y sus campos de edición](imagenes/07-editor-de-recortes.png)

**Añadir región** abre los campos del fragmento. Tras **Guardar fragmentos**, aparece una fila nueva en Biblioteca y el original sigue disponible.

## 3. Prepara una mesa

1. En **Pads**, pulsa **Añadir panel**. Abre el menú **⋯** de la mesa y elige **Configurar mesa**.
2. En **Mesa**, selecciona **Etiqueta** o **Favoritos**. El número entre paréntesis es la cantidad de sonidos elegibles. **Orden** se aplica a los pads y a la tabla de Atajos. **Ancho** cambia el espacio que ocupa la mesa.
3. Arrastra el asa de su encabezado para cambiar la posición. También puedes usar **⋯ → Mover**.

![Panel lateral Mesa con el selector Etiqueta abierto y las cantidades de sonidos visibles](imagenes/04-configuracion-mesa.png)

Al abrir **Etiqueta** puedes comparar cuántos sonidos hay en cada grupo. Solo se convierten en pads los sonidos del grupo que tengan una tecla asignada.

4. Abre **Atajos** en el panel lateral o desde el menú **⋯**. Elige una combinación **Mayús + número** en **Atajo del panel**.
5. Si la lista es larga, filtra por nombre. Junto al sonido, pulsa **Capturar** y presiona una letra o un número. También puedes usar el selector de la fila.
6. Si aparece un aviso de tecla ocupada, elige otra o libera la tecla en su fila original. Pulsa **Escape** mientras capturas para cancelar la captura.

![Pestaña Atajos filtrada por Tensión con una advertencia de que A ya pertenece a Aplauso 2](imagenes/05-atajos-conflicto.png)

Al pulsar **Capturar** y luego una tecla ocupada, el aviso muestra quién la tiene asignada. La tecla anterior se conserva.

## 4. Dispara efectos en vivo

- Pulsa un pad o activa su mesa y usa la tecla que aparece en el pad. La mesa que recibe los atajos queda delineada y aparece al lado del medidor. El pad que suena baja y enciende su borde.
- Usa **/** para abrir **Buscar sonidos**. Busca por nombre o etiqueta, incluso si el sonido no tiene tecla. Usa las flechas para seleccionar y **Enter** para disparar.
- El medidor indica el pico de salida en **dBFS** después del volumen maestro y del limitador. Cuanto más se acerca a 0, mayor es el nivel. Con el modo **Superpuesto**, lee la mezcla y la barra muestra los sonidos activos. En silencio, la lectura vuelve a **−∞**.
- Usa **Detener todo** para cortar la salida. En **Configuración → Reproducción** puedes elegir **Exclusivo** o **Superpuesto**, y qué ocurre cuando disparas de nuevo el mismo sonido.

![Aplauso 2 reproduciéndose con pad luminoso, señal en el medidor y Atajos de Reacciones separado](imagenes/02-medidor-de-senal.png)

Al disparar **Aplauso 2**, se iluminan el borde y la base del pad. En la barra inferior aparecen su nombre y su pico. **Atajos · Reacciones** indica la mesa que recibe el teclado.

<details>
<summary>Ver la búsqueda y un ejemplo con dos sonidos superpuestos</summary>

![Búsqueda rápida con resultados para Redoble](imagenes/03-busqueda-rapida.png)

Pulsa **/** y escribe el nombre o la etiqueta del sonido.

![Aplauso y Redoble superpuestos con el pico de la mezcla en el medidor](imagenes/02b-medidor-superpuesto.png)

Con **Superpuesto** activo, dispara los dos pads. La barra lista ambos sonidos y mide el pico de la mezcla.

</details>

| Control | Qué hace |
| --- | --- |
| **/** | Abre la búsqueda rápida en Pads. |
| **↑ / ↓** y **Enter** | Seleccionan y disparan un resultado de búsqueda. |
| **Mayús + número** | Activa los atajos de la mesa que tiene esa combinación. |
| **Letra o número asignado** | Dispara el sonido de la mesa activa. |
| **Escape** | Cierra la búsqueda o un menú. En Pads, sale del modo de atajos del panel. |
| **Espacio** | Detiene la salida cuando el foco está en un pad o en un botón de sonido y hay reproducción. |

## 5. Exporta y respalda

- **WAV de un sonido**. En Biblioteca, usa **Más acciones → Exportar WAV**. Para varios sonidos, marca sus casillas y usa **Exportar ZIP** en la selección.
- **ZIP de respaldo**. En **Configuración → Respaldos**, pulsa **Exportar respaldo**. Incluye audios, fragmentos, borradores, paneles y preferencias.
- **Restaurar ZIP**. Selecciona el respaldo. **Combinar** añade sus sonidos y mantiene las preferencias del destino. **Reemplazar** sustituye los datos y preferencias del perfil actual por los del respaldo y pide confirmación. Exporta un respaldo del destino antes de reemplazarlo si quieres conservarlo.
- **Catálogo JSON**. **Exportar catálogo JSON** genera una lista de nombres y etiquetas para consultar fuera de AuraPads. Para trasladar también los audios y las preferencias, usa el ZIP completo.

![Configuración con controles de reproducción, almacenamiento, respaldos y exportación del catálogo](imagenes/08-respaldos.png)

En **Respaldos**, **Exportar respaldo** descarga el ZIP, **Restaurar ZIP** abre el selector de archivos y **Exportar catálogo JSON** descarga los nombres y etiquetas.
