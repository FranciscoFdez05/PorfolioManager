# Changelog

Todos los cambios reseñables de este proyecto.

El formato sigue [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/) y el
versionado es [SemVer](https://semver.org/lang/es/), interpretado así (aquí no
hay API pública que romper, sino datos de usuario y un despliegue que se
actualiza en sitio):

- **MAYOR** — la actualización pide intervención manual.
- **MENOR** — funcionalidad nueva. Puede subir el esquema; la migración se
  aplica sola al arrancar.
- **PARCHE** — correcciones. No toca el esquema.

Cada versión indica **si toca el esquema de la base de datos**, porque es lo que
decide cómo se deshace la actualización:

- **No lo toca** → basta con volver a la imagen anterior.
- **Lo sube** → al migrar se guarda `data/backups/auto/<portfolio>_pre-esquema-N-a-M_*.db`,
  exento de rotación. Volver atrás es levantar la imagen anterior y restaurar
  ese fichero.

---

## [7.0.0] — 2027-01-01

El cambio de año se hace solo: el año nuevo sale en los selectores y hereda las
mensualidades y los ingresos recurrentes. Vista patrimonio permite ver años anteriores.

**Esquema de base de datos:** no lo toca (sigue en el **44**).

**Al actualizar:** nada que hacer. La primera vez que abras la aplicación, si el año en
curso todavía no tiene mensualidades o ingresos recurrentes propios, se copian los del
último año que tengas. Si no quieres alguno, bórralo y no volverá a aparecer.

### Cambiado

- **El año en curso sale siempre en los selectores** de Gastos, Ingresos, Ventas, Ahorro,
  Staking y Earn, aunque todavía no tenga nada apuntado. Antes, en enero había que crearlo
  con «Añadir año» o apuntar algo en él.
- **Borrar el año en curso en Gastos, Ingresos o Ventas lo deja vacío**, y sigue en el
  selector para volver a usarlo.
- **El informe en PDF de Vista patrimonio es el del año que estés viendo**, igual que el
  CSV de los meses.

### Añadido

- **Las mensualidades y los ingresos recurrentes pasan solos al año nuevo.** Al abrir la
  aplicación se copian los del año anterior más cercano y un aviso dice cuántos. Se hace
  una sola vez por año en cada portfolio, no toca un año que ya tenga los suyos y conserva
  los gastos que ya hubiera, por ejemplo los del Atajo de iOS. Las cuotas de las deudas no
  se duplican: las sigue poniendo la aplicación.
- **Selector de año en Vista patrimonio.** Cambia las tarjetas, los gráficos de gastos e
  ingresos, la evolución, los popups y las descargas; un año pasado se ve entero. El
  patrimonio y los próximos cobros y pagos son siempre los de hoy.

---

## [6.9.0] — 2026-12-30

Los dividendos salen en el gráfico de cada activo, el eje de fechas se salta el mercado
cerrado, reiniciar una cuenta solo cambia su saldo y Gastos e Ingresos revisan la fecha y
el importe antes de guardar.

**Esquema de base de datos:** no lo toca (sigue en el **44**).

**Al actualizar:** nada que hacer. Si habías reiniciado alguna cuenta, sus entradas,
salidas, comisiones, intereses y dividendos volverán a contar toda la historia; el saldo
no cambia.

### Cambiado

- **Reiniciar una cuenta solo cambia su saldo.** Antes, sus entradas, salidas, comisiones,
  intereses y dividendos dejaban de contar lo anterior al reinicio. Ahora cuentan toda la
  historia, y en los datos de la cuenta las comisiones, los intereses y los dividendos
  llevan «(total histórico)». Un interés o un dividendo de ese día o anterior consta como
  ingresado, pero no se suma al saldo que escribiste. En el PDF y en el CSV, el saldo
  inicial de una cuenta reiniciada es el de partida de toda la historia, para que la fila
  cuadre.
- **El gráfico del activo se salta el tiempo en que el mercado está cerrado.** Con la
  cotización de TradingView, noches, fines de semana y festivos ya no dejan huecos ni
  tramos rectos: la línea y las velas van seguidas. También en «Comparativa índices».
- **Los gráficos del activo aprovechan mejor el alto**: por encima del máximo y por debajo
  del mínimo queda solo el sitio de sus cifras, sin la franja vacía de antes.
- **Línea y Velas son ahora dos botones con icono**; el nombre sale al pasar el cursor.
- **El arranque no espera a la copia automática del día**, que se hace justo después en
  segundo plano. Solo se hace antes si la actualización tiene que migrar la base de datos.
- **Si los servicios de cambio de divisa no responden, la aplicación no se queda
  esperando**: tras un fallo usa durante un minuto el último tipo conocido, si lo hay, en
  vez de reintentarlo en cada petición.
- **La leyenda de los gráficos circulares de Vista patrimonio deja leer los nombres**: si
  falta sitio, se encoge el círculo y no el texto.

### Añadido

- **Dividendos cobrados en el gráfico del activo**, con puntos ámbar sobre la línea. Salen
  de la ventana Dividendos (los que tienen día y ya se han cobrado) y enseñan el total, las
  acciones, el importe por acción y los impuestos. Si coinciden con una compra se ven como
  un anillo alrededor de ella, y en el calendario de fechas esos días llevan un punto ámbar.
- **Número de apuntes de cada categoría u origen** (×3) en los gráficos de gastos e
  ingresos de Vista patrimonio y en sus popups.
- **Filas numeradas y total al pie en las tablas de los popups** de Vista patrimonio. Al
  buscar, los dos cuentan solo lo que queda a la vista.
- **Revisión de la fecha y del importe al guardar un gasto, un ingreso o un gasto
  fraccionado.** Una fecha que no existe o un importe que no es un número no se guardan.
  Si la fecha es de otro mes, avisa y se acepta al pulsar Guardar otra vez.
- **README y documentación completa en inglés** (`README.en.md` y `DOCUMENTATION.en.md`).

---

## [6.8.0] — 2026-12-29

Los popups de la Vista patrimonio dejan entrar en cada categoría, juntan las distintas
formas de escribir un mismo concepto y buscan mejor.

**Esquema de base de datos:** no lo toca (sigue en el **44**).

**Al actualizar:** nada que hacer.

### Cambiado

- **El gráfico de una categoría une las formas de escribir el mismo concepto.** Antes,
  «Peluquería» y «Peluqueria» salían como dos porciones. Ahora se juntan si solo cambian
  mayúsculas, tildes, espacios, el plural, el plazo («1/3») o una errata, y también si una
  es la otra con una palabra corta delante o un único añadido detrás. La porción lleva el
  nombre más usado. Los apuntes no se modifican: en la tabla siguen como se escribieron.
- **El buscador de los popups encuentra mejor.** Ya no distingue tildes. Si hay conceptos
  que empiezan por lo escrito, enseña esos con sus otras formas y no los que solo lo llevan
  en medio; si no los hay, busca en cualquier palabra, luego en trozos y por último admite
  una errata. Se pueden combinar palabras de varias columnas, como el concepto y la cuenta.

### Añadido

- **Entrar en una categoría desde los popups completos de Gastos e Ingresos**: al pulsar su
  porción o su fila en la leyenda se ven solo sus apuntes, y «← Volver» regresa a la vista
  anterior. Antes solo se podía desde los gráficos de la página. También se puede desde
  «Otras», y la categoría se conserva al cambiar de periodo.

---

## [6.7.0] — 2026-12-26

Resumen del año en inversiones y en dinero, el saldo de cada cuenta paso a paso y
reinicios de cuentas que ya no recortan las cifras del año.

**Esquema de base de datos:** no lo toca (sigue en el **44**). La tabla nueva
`wrapped_anual` se crea sola y la versión anterior la ignora.

**Al actualizar:** nada que hacer.

### Añadido

- **Wrapped del año**, en el menú ··· de Vista inversiones, Vista patrimonio, Gastos e
  Ingresos. El de inversiones enseña las mejores y peores del año, la que más ganó y
  perdió, los días extremos y el resultado de cada mes; el de dinero, ingresos, gastos,
  balance, mejores y peores meses y en qué se fue. El de cada año sale solo el 20 de
  diciembre y se queda junto a los anteriores, también si se purga el histórico (solo
  se pierde al borrarlo entero).
- **Menú ··· en Vista patrimonio**: wrapped, categorías, CSV de los meses e informe en PDF.
- **Paso a paso**, pestaña nueva en la ventana de cada cuenta y en el menú ··· de su
  tarjeta: sigue el saldo movimiento a movimiento (ingresos, gastos, mensualidades,
  transferencias, comisiones, intereses y dividendos), con una barra que dibuja cuánto
  sube o baja y lo que queda. Por mes o por año, con el resumen del periodo arriba, el
  día del reinicio marcado y lo pendiente aparte.

### Cambiado

- **Reiniciar cuentas a mitad de año ya no recorta las cifras del año.** El
  histórico de una cuenta reiniciada empezaba el día del reinicio, así que la
  variación del año, las gráficas, las entradas y salidas, el desglose y la Cuenta
  de ahorro perdían los meses anteriores. Ahora esos meses se calculan hacia atrás
  desde el saldo real, con la misma regla que ya usaba Métricas. El saldo de hoy no
  cambia.
- **Al entrar en «Otras» en los popups de la Vista patrimonio**, cada concepto tiene ya
  su porción. Antes los pequeños se volvían a juntar en otra «Otras» y había que entrar
  varias veces.

### Corregido

- **Una casilla vacía al reiniciar dejaba la cuenta a 0 €.** Pasaba también con
  todas a la vez al escribir la fecha con barras (`01/03/2026`), que vaciaba las
  casillas y se guardaba igual. Ahora se avisa de la que falta, en la ventana y en
  `POST /api/cuentas/reiniciar`, y las barras y los puntos valen como en el servidor.
- **Quitar «Contar desde» contaba dos veces la historia.** El saldo de ese día se
  quedaba como inicial y se le volvía a sumar todo lo anterior. Ahora el inicial se
  recalcula y el saldo de hoy no cambia, salvo que se escriba otro.
- **Reiniciar otra vez a una fecha anterior** proponía el saldo del primer reinicio
  en vez del que había ese día.
- **Saldo durante el mes (Métricas)** no contaba los importes negativos, como una
  devolución, y ponía en otro día los apuntes con fecha aaaa-mm-dd o de otro mes: el
  final de un mes podía no coincidir con el inicio del siguiente.
- **Comisiones pagadas (Cuentas)** olvidaba las anteriores al reinicio.
- Una transferencia de menos de medio céntimo se guardaba como 0,00 €; ahora se
  rechaza. `GET /api/cuentas/saldos-mes` responde 400 y no 500 con años imposibles.
- **Registro de errores**: el texto que manda el navegador ya no puede hacerse pasar por
  una entrada propia del log. Sus saltos de línea se quitan y cada línea del stack va
  marcada con `|`.
- **Página Activos**: el color y el ticker de cada tarjeta se escapan antes de pintarlos,
  como ya se hacía con el nombre.

---

## [6.6.0] — 2026-12-25

Los gráficos circulares de la vista patrimonio y de los gastos recurrentes dejan
elegir cuánto detalle se ve.

**Esquema de base de datos:** no lo toca (sigue en el **44**).

**Al actualizar:** nada que hacer.

### Añadido

- **Desglosar «Otras» en los popups de la Vista patrimonio**: al pulsar esa
  porción, o su fila en la leyenda, el círculo se reparte entre los conceptos que
  junta, y la tabla y el total pasan a ser solo los suyos. Si aún quedan muchos
  se puede volver a entrar, y **← Volver** deshace cada paso. Antes no había forma
  de ver en el gráfico qué contenía.
- **Agrupar en Otras / Mostrar todas** en esos mismos popups: la segunda opción
  da una porción a cada concepto en vez de juntar los pequeños. Solo sale cuando
  hay una porción «Otras», y la elección se recuerda.
- **Simple / Avanzado en Conceptos recurrentes por tipo** (métricas de gastos):
  **Simple** deja un solo anillo y una leyenda con los tipos; **Avanzado** añade
  los conceptos de cada tipo, como hasta ahora, y sigue siendo lo que sale de
  serie. La elección se recuerda.

### Corregido

- **Próximos 30 días de la Vista patrimonio**: un ingreso recurrente con día de
  cobro hoy ya no sale como pendiente, porque la aplicación ya lo da por cobrado.
  Los pagos de hoy se siguen mostrando.

---

## [6.5.0] — 2026-12-24

Las herramientas llevan su documentación dentro de la aplicación, y los gráficos
de dividendos y de la vista patrimonio dan más detalle.

**Esquema de base de datos:** no lo toca (sigue en el **44**).

**Al actualizar:** nada que hacer.

### Cambiado

- **Cada release incluye `SHA256SUMS`**, con el hash del `.tar.gz` de
  instalación, para comprobar que la descarga está completa y sin alterar.

### Añadido

- **Documentación de las herramientas**: qué hace cada una, qué datos pide, un
  ejemplo con su captura, casos de uso y avisos. Se abre con el botón
  **Documentación** de cada herramienta, o entera con **Guía completa**. También
  se lee en GitHub: `docs/herramientas.md`.
- **Rendimiento por dividendo en Métricas › Dividendos**: el selector **Dinero /
  Rendimiento** ordena las barras por los euros cobrados, como hasta ahora, o por
  lo que rinde cada activo: lo cobrado en el año elegido (o en total) entre lo que
  tienes invertido ahora en él. Debajo sale el rendimiento conjunto y los activos
  que no lo tienen por no quedar posición. La elección se recuerda.
- **Ver los apuntes de una porción en la Vista patrimonio**: al pulsar una
  categoría de gasto o un origen de ingresos, en el gráfico o en su leyenda, se
  abre el popup solo con sus apuntes. Antes había que abrir la ventana entera y
  buscarlos.
- **Avisos de licencia de terceros** (`THIRD-PARTY-NOTICES.txt`) dentro de la
  imagen Docker.

---

## [6.4.0] — 2026-12-23

Nueva vista del patrimonio y actualizaciones a través de las releases de GitHub,
con la imagen Docker ya construida.

**Esquema de base de datos:** no lo toca (sigue en el **44**).

**Al actualizar:** nada que hacer. Esta versión aún se construye en el servidor;
las siguientes se descargan ya hechas.

### Añadido

- **Imagen Docker publicada con cada release**, para amd64 y arm64 (Raspberry
  Pi). `docker-update.sh` la descarga en vez de construirla y, si no puede, la
  construye como hasta ahora.
- **Instalación sin clonar el repositorio**: cada release lleva un `.tar.gz` con
  el Compose, la configuración de ejemplo y las instrucciones.
- **Vista patrimonio**, una segunda vista general para el dinero: patrimonio
  neto, tasa de ahorro, gráficos circulares de gastos, ingresos, lo que tienes y
  lo que debes, evolución mensual y próximos cobros y pagos. Los botones abren
  los datos de cada ventana en un popup, sin salir de la vista,
  y un interruptor decide si lo invertido cuenta como gasto.

### Cambiado

- «Vista general» es ahora un desplegable con **Vista inversiones** (la de
  siempre) y **Vista patrimonio**. Cada una se oculta o se elige como página de inicio en Ajustes › Módulos.
- **Las actualizaciones siguen las releases** y no lo último de `main`: Ajustes
  anuncia una versión solo cuando ha pasado las pruebas y su imagen está subida.

### Corregido

- **«procReady not received» en los logs de Docker.** La comprobación de salud
  de Caddy dejaba procesos sin recoger cada 30 s hasta agotar su límite de 100,
  y Docker ya no podía ni lanzarla. El contenedor lleva ahora `init: true` y la
  sonda pregunta solo por HTTP, que es lo que habla siempre el puerto principal.
  `docker-update.sh` recrea el proxy solo.

---

## [6.3.1] — 2026-12-16

Las cifras de la cartera se calculan solo en el servidor y se corrigen los
errores 502 esporádicos al refrescar cotizaciones.

**Esquema de base de datos:** no lo toca (sigue en el **44**).

**Al actualizar:** nada que hacer.

### Corregido

- **«Todos los portfolios» enseñaba posiciones hinchadas.** No descontaba las
  ventas hechas en Ventas, las transferencias entre wallets ni los canjes. Cada
  activo sale ya con la misma posición que dentro de su portfolio, así que los
  totales de esa vista cambian.
- **Una fila o una operación sin cantidad ya no descuenta su comisión en
  cripto** en los cálculos del servidor, igual que en Ventas.
- **502 esporádicos al refrescar cotizaciones en Docker.** Caddy guardaba las
  conexiones ociosas 2 minutos y gunicorn las cierra a los 5 s: si un POST caía
  en una que se estaba cerrando, fallaba y ese activo se quedaba sin actualizar
  el precio. Caddy las suelta ahora a los 3 s.

### Cambiado

- **Las cifras de la cartera se calculan solo en el servidor.** El navegador
  repetía el FIFO en coma flotante; ahora lee `resumen`, que llega dentro de la
  ficha de cada activo. Con datos correctos las cifras son las mismas. Solo
  cambian con datos defectuosos: una fecha imposible (31-02) va al final en vez
  de contar como 3 de marzo, y un importe que no es un número («12abc») cuenta
  como cero.

---

## [6.3.0] — 2026-12-02

Correcciones de la auditoría del 2026-12-01 en los cálculos fiscales y de
rentabilidad, y réplica de las copias fuera del disco de datos.

**Esquema de base de datos:** lo sube al **44**.

**Al actualizar:** entra en Ajustes › General y pulsa «Rellenar tipos de
cambio». La migración descarta los tipos de cambio que se descargaron de Yahoo
con un día de desfase, y hasta que se vuelvan a pedir esas operaciones salen
como pendientes de tipo de cambio. Los tipos escritos a mano no se tocan.

### Corregido

- **Cuota del ahorro de 2025 en adelante.** La parte de la base del ahorro que
  pasa de 300.000 € tributaba al 28 %; desde 2025 es el 30 % (Ley 7/2024). Se
  añade también la escala de 2015.
- **TWR y drawdown optimistas.** Un día con una aportación grande y una caída
  se descartaba del cálculo y la pérdida no aparecía. Ahora se mide suponiendo
  el flujo al inicio del día y la TWR sale marcada como «aproximada».
- **Tipos de cambio con un día de desfase.** En horario de verano se guardaba
  el cierre de cada día con la fecha del anterior. Además se descartan los
  cierres imposibles del proveedor (ceros o valores que se apartan más del
  doble de la mediana).
- **Ventas de otra cartera.** La caché de la liquidación podía devolver la de
  otra cartera tras cambiar de una a otra.
- **Cartera y Ventas cuadran con compras y ventas del mismo día.** La posición
  de Cartera aplicaba los movimientos de un día en el orden en que estaban
  apuntados, y una venta anotada antes que la compra de ese mismo día dejaba
  otra cantidad y otro coste que el FIFO de Ventas. Ahora las dos aplican
  primero las compras. Solo cambian las cifras de los activos con compras y
  ventas el mismo día.
- **XIRR en periodos cortos con pérdidas.** Donde salía «sin dato», ahora se
  enseña la rentabilidad del dinero en el periodo, sin anualizar.
- **Comparador de divisas.** La referencia de «ayer» tomaba en verano una vela
  de la misma sesión.

### Añadido

- **Réplica de las copias automáticas** en otra carpeta
  (`PORTFOLIO_HOST_REPLICA_DIR` en Docker, `[backups] replica_dir` sin él).
  Cada réplica se verifica (ZIP íntegro e `integrity_check` de cada portfolio)
  y, si falla, avisa por Telegram.
- **Regla de los dos meses en cripto configurable**
  (`[fiscal] antiaplicacion_cripto_meses`: 0, 2, 12 o `12-posterior`, que
  solo cuenta las recompras del año siguiente a la venta como la letra e del
  art. 33.5; por defecto 12, como hasta ahora). El criterio aplicado sale en el informe de la Renta.
- **Aviso de ventas sin existencias en la Cartera.** Si una venta, envío o
  comisión pide más participaciones de las que había, la ficha del activo
  marca la Cantidad con un «!» y la Vista general, el nombre; el texto dice la
  fecha de la primera y cuántas faltan. La cantidad no cambia: se sigue
  descontando solo lo disponible, que es lo que ya tenías en pantalla. Ventas
  ya marcaba esas ventas con incidencia. `GET /api/activos/rendimiento-batch`
  añade `salidasSinExistencias` a cada activo.

### Cambiado

- **Motor de posición de cartera reorganizado, sin cambiar ninguna cifra.** El
  FIFO de cartera pasa a `core/posicion.py` (puro), la lectura de cada fuente
  de movimientos a `stores/eventos_posicion.py` (una función por fuente) y
  `stores/rendimiento_activo.py` queda como fachada con la misma API. Lo fija
  un test de caracterización con 300 carteras ficticias e igualdad exacta
  (`tests/test_posicion_caracterizacion.py`).

---

## [6.2.0] — 2026-11-30

Planificación estrena **Estacionales**: lo que ha ganado o perdido tu dinero
cada año y cada mes con las posiciones que tenías de verdad en cada momento.

**Esquema de base de datos:** no lo toca (sigue en el **43**).

**Al actualizar:** nada que hacer.

### Añadido

- **Planificación › Estacionales.** Página nueva con lo que ha ganado o
  perdido tu dinero cada año y cada mes, con las posiciones que tenías de verdad
  en cada momento (también las ya vendidas): gráfico de años superpuestos,
  tabla mensual por años con fila de media y comparativa por activo. Se
  elige todo, uno o varios tipos (Cripto, Acciones, ETFs, Comoditis…) o los
  activos sueltos que quieras, en euros o en %. Comprar o vender no cuenta como
  ganancia; sí lo que pagaste de más o de menos respecto al cierre del día.
  Cifras de cabecera: desde el principio, año en curso, media anual, años al
  alza y mejor y peor mes. Empieza el día de la primera compra y solo muestra
  los años en que tuviste activos; los años se eligen en un desplegable y el
  gráfico, la tabla y la comparativa se pueden plegar. La comparativa sigue el
  orden de la Vista general.

---

## [6.1.0] — 2026-11-29

El resumen anual de activos pasa a tener página propia, con los días y velas
extremos de la cartera; Métricas dibuja la evolución en velas; Ajustes › HTTPS
enseña los certificados y los aparatos conectados y permite echarlos; y la
mayoría de las vistas cargan bastante más rápido.

**Esquema de base de datos:** no lo toca (sigue en el **43**).

**Al actualizar:** nada que hacer.

### Añadido

- **Planificación › Resumen anual.** El resumen de compras por año de
  adquisición deja de ser una sección de Métricas y tiene página propia: KPIs
  de todos los años y del año elegido, reparto por tipo de activo, mejores y
  peores activos del año y tabla por activo con fila de total.
- **Días y velas extremos.** En el resumen anual, los cinco días que más se
  ganó y más se perdió y las cinco velas diarias con más subida y más bajada,
  del año elegido o de todo el histórico, por € o por %. Se descuenta el dinero
  que entró o salió, y al pulsar una fila se abre el gráfico de velas del
  entorno (`GET /api/portfolio/dias-extremos`).
- **Métricas: evolución en velas.** Los gráficos de evolución se pueden ver en
  línea o en velas, con temporalidad según el rango elegido.
- **Gastos: reparto por concepto.** La tabla de una categoría muestra el
  reparto por concepto; el anillo de Gastos puede repartir un tipo por
  concepto; nuevo anillo doble **Conceptos recurrentes por tipo**; las barras
  mensuales de Gastos e Ingresos van apiladas por tipo; y el campo Concepto
  sugiere los conceptos ya usados en el tipo.
- **Ajustes › HTTPS: certificados y aparatos.** Lista de los certificados que
  hay ahora mismo (CA interna y el que entrega el proxy para cada nombre, con
  su huella SHA-256) y de los aparatos que se han conectado por HTTPS.
- **Ajustes › HTTPS: cerrar sesión y bloquear IP de un aparato.** Pide la
  contraseña y, con la verificación en dos pasos activa, el código de Telegram
  o la frase de recuperación. No deja bloquear la IP propia ni las de loopback,
  y avisa por Telegram de cada acción. Las IPs bloqueadas van en
  `data/tls/bloqueados.json`: borrarlo desbloquea sin reiniciar.

### Cambiado

- **Rendimiento.** Varias rutas cachean su resultado hasta que cambia la base
  de datos, el día o un tipo de cambio usado, y se quitaron consultas N+1 y
  cálculos repetidos. Tiempos medios de respuesta en una cartera de prueba:
  `/api/cuentas` 49 → 5 ms, `/api/patrimonio` 107 → 17 ms,
  `/api/cuenta-ahorro` 109 → 5 ms, `/api/portfolio/dias-extremos` 82 → 2 ms,
  `/api/metricas/compras-anuales` 32 → 2 ms, `/api/ingresos/todos` 20 → 2 ms,
  `/api/hipotecas` 17 → 3 ms, `gastos-categorias` 40 → 2 ms y
  `/api/activos-serie-dia` del año 169 → 92 ms. Las respuestas no cambian.
- **Métricas: evolución con rangos largos.** La línea se dibuja con los puntos
  reducidos (sin perder picos, el primero ni el último) y el historial se
  reutiliza un rato al cambiar de línea a velas o de temporalidad, en vez de
  pedirse otra vez.
- **Formato de importes y fechas en el navegador.** Los formateadores se crean
  una vez en lugar de en cada llamada.

### Corregido

- **Flujo incoherente al guardar un snapshot.** Si el flujo guardado deja sin
  explicar más de un 5 % del valor anterior y el cambio del invertido lo
  explica mejor, se guarda vacío («no fiable») y TWR y XIRR usan el cambio del
  invertido para ese tramo. Pasaba, por ejemplo, tras una restauración.

## [6.0.1] — 2026-11-27

Retoques en la ventana Dividendos: el resumen lateral ya no alarga la página y
elegir el tipo de dividendo se entiende sin abrir el formulario.

**Esquema de base de datos:** no lo toca (sigue en el **43**).

**Al actualizar:** nada que hacer.

### Cambiado

- **Dividendos: elegir entre ingreso y reinversión.** El primer paso de
  «Añadir dividendo» pasa de dos botones iguales a dos tarjetas, cada una con
  una línea que explica qué hace: «Ingreso» (se cobra en efectivo) y
  «Reinversión» (se compran participaciones del mismo activo). Se resaltan con
  el acento del tema al pasar el ratón o al llegar con el teclado, y en
  pantallas estrechas se apilan.

### Corregido

- **Dividendos: el resumen lateral desbordaba la página.** Con el bloque de
  ingresos pasivos y su lista por activo, la columna de tarjetas pasaba del
  final de la tabla y la página entera hacía scroll. Ahora la tabla y el
  lateral terminan a la misma altura y el lateral se desplaza por dentro. En
  pantallas de 1280px o menos, donde el resumen va debajo de la tabla, se queda
  como antes.

## [6.0.0] — 2026-11-26

Las fusiones y canjes de valores se registran con su tratamiento fiscal, y
Métricas enseña qué se compró cada año y cómo rinde hoy lo que queda de ello.

**Esquema de base de datos:** sube al **43** (antes el 42; tabla nueva `canjes`).
Volver atrás es levantar la imagen anterior y restaurar
`data/backups/auto/<portfolio>_pre-esquema-42-a-43_*.db`; la imagen anterior
también funciona sin restaurar, pero ignora los canjes registrados (la
posición y las ventas salen como si no existieran).

**Al actualizar:** nada que hacer.

### Añadido

- **Fusiones y canjes de valores.** En el menú ··· de la ficha de un activo,
  «Registrar fusión o canje» apunta a mano un canje (por ejemplo, unas acciones absorbidas por
  otra empresa). En el régimen neutral (art. 81 LIS) cada lote entregado pasa
  al activo recibido con su coste y su fecha de adquisición original, así que
  el FIFO de las ventas posteriores los consume por esa fecha; la compensación
  en dinero rebaja el coste y los picos se declaran como una venta. En el
  régimen general tributa como una permuta a valor de mercado. Se previsualiza
  antes de guardar, mueve la posición de la cartera y sale en Ventas y en el
  informe anual con los lotes traspasados.
- **Resumen anual de activos en Métricas.** Nueva sección en Portfolio con lo
  que se compró cada año: cuánto se invirtió, qué parte sigue en cartera tras
  las ventas (FIFO), su valor actual y su rendimiento latente en € y %, por año
  y por activo. Lo vendido sale como porcentaje vendido; su resultado sigue en
  Ventas. Endpoint `GET /api/metricas/compras-anuales`.

### Corregido

- **Reiniciar cuentas ya no estropea Métricas.** La gráfica «Saldo durante el
  mes» arrancaba cualquier mes anterior al reinicio en el saldo nuevo, así que
  los años anteriores salían mal. Ahora esos meses se calculan hacia atrás
  desde el saldo real del reinicio, descontando lo ocurrido entre medias. La
  ventana Cuentas sigue contando solo lo posterior.

## [5.9.1] — 2026-11-23

El mapa de Paneles en «Hoy» va al día: la línea de las acciones avanza con la
sesión y la vista previa enseña la vela de hoy.

**Esquema de base de datos:** no lo toca (sigue en el **42**).

**Al actualizar:** nada que hacer.

### Corregido

- **Mapa en «Hoy»: la línea de las acciones no avanzaba.** Con horario de
  bolsa, el eje acababa en la última vela y la línea llenaba siempre la casilla
  entera. Ahora el eje es la sesión entera de hoy y la línea se va completando
  como la de la cripto. El horario sale de las velas de días anteriores del
  propio activo (la hora más temprana y la más tardía con vela), sin tabla de
  horarios por bolsa; sin días anteriores en las velas, se queda como antes.
- **Mapa en «Hoy»: valores poco negociados.** Una acción con horas sin
  operaciones (Nextera o Altria en Xetra) salía «Cerrado» a media sesión,
  tenía la línea partida en trozos y se quedaba a medias. Ahora solo sale
  cerrada pasada su hora de cierre, los huecos entre velas se unen (son ratos
  sin operaciones, no datos que falten) y, tras más de 30 minutos sin velas, la
  línea sigue con el último precio hasta ahora o hasta el cierre.
- **Vista previa del mapa en el día anterior.** El gráfico incrustado de
  TradingView solo tiene datos al cierre del día en bolsas como Xetra
  («End of day data») y no enseñaba la sesión en curso. La vista previa de los
  mapas de Paneles y de Análisis pasa a ser un gráfico de velas propio con las
  velas diarias del feed, que sí traen la de hoy: apertura, máximo, mínimo,
  cierre y variación sobre el cierre anterior en la cabecera, unos cinco meses
  de velas y el último precio marcado. Las velas salen de la ruta nueva
  `GET /api/market/velas?symbol=`. La opción «Precargar» del mapa sigue y ahora
  pide de antemano las velas en vez de cargar iframes, así que ya no ocupa más
  memoria.

---

## [5.9.0] — 2026-11-21

Las cuentas cuadran con el banco: cada movimiento cuenta desde su día, se
pueden reiniciar a un saldo real y su ventana enseña todos los movimientos con
el saldo tras cada uno.

**Esquema de base de datos:** sube al **42** (antes el 41; columna `cuentas.inicio`).
Volver atrás es levantar la imagen anterior y restaurar
`data/backups/auto/<portfolio>_pre-esquema-41-a-42_*.db`; la imagen anterior
también funciona sin restaurar, ignorando la columna (vuelve a contar toda la
historia de cada cuenta).

**Al actualizar:** nada que hacer. El saldo de las cuentas puede cambiar en el
mes en curso: lo que aún no ha llegado su día deja de restarse o sumarse.

### Corregido

- **Saldo de las cuentas contado antes de tiempo.** Las mensualidades, los
  ingresos recurrentes, las transferencias, los gastos e ingresos, los
  intereses y los dividendos del mes en curso contaban desde el día 1 aunque su
  fecha o día de cobro fuera posterior a hoy (una mensualidad del 28 ya estaba
  restada el 21). Ahora cada uno cuenta desde su día, con el día de cobro de la
  mensualidad o del recurrente (y su excepción de ese mes) cuando no tiene
  fecha propia. Afecta igual al saldo, al histórico y a los gastos por
  categoría de la ventana Cuentas.
- **Cuenta de ahorro: saldo distinto del de Cuentas.** La ventana recalculaba
  el saldo por su cuenta: no sumaba las mensualidades ni los ingresos
  recurrentes cobrados en la cuenta de ahorro, y sí lo que aún no había
  llegado su día (transferencias, gastos, intereses y dividendos posteriores a
  hoy). Ahora sigue la misma regla que Cuentas, y la tabla de gastos e
  ingresos enseña también mensualidades y recurrentes.
- **Cuenta de ahorro: bloque de la cuenta bancaria.** Sumaba todas las
  mensualidades e ingresos recurrentes, aunque un mes se cobraran con otra
  cuenta. Ahora solo cuenta los que ese mes pasan por la bancaria.

### Añadido

- **Reiniciar cuentas.** Las cuentas llegaron después que Gastos e Ingresos, así
  que su saldo calculado desde el principio no casaba con el real. Desde
  **Cuentas › ··· › Reiniciar cuentas…** se elige un día y se escribe lo que
  tenía de verdad cada cuenta al terminarlo (cada casilla trae el saldo
  calculado a esa fecha); desde entonces solo cuenta lo posterior, en el saldo,
  la gráfica, el desglose y la ventana Cuenta de ahorro. No se borra nada: lo
  anterior sigue en Gastos, Ingresos y Transferencias, y en la ventana de cada
  cuenta sale como «Antes del inicio», sin saldo y fuera de los totales. Cada
  cuenta también tiene su «Contar desde» en Editar cuenta; vaciarlo vuelve a
  contar toda la historia. Ruta: `POST /api/cuentas/reiniciar`.

- **Ventana de una cuenta con más detalle.** Pestaña nueva **Movimientos** con
  todo lo que mueve la cuenta; **Ingresos y gastos** incluye ahora
  mensualidades, ingresos recurrentes, intereses y dividendos; las tablas
  llevan una columna **Saldo** con el saldo tras cada movimiento (calculado en
  el servidor sobre todos ellos, así que cuadra con la tarjeta aunque la tabla
  esté filtrada) y marcan como **Pendiente** lo que aún no ha llegado. El
  selector de año tiene la opción **Todos** para ver toda la historia, y
  pulsar una fila abre su detalle (fecha y día en que cuenta, concepto,
  categoría o cuenta de origen y destino, importe, comisión, tu parte y la de
  otros en un fraccionado, saldo antes y después, estado y nota), con el botón
  para editar la transferencia o ir a la página donde está apuntado. El
  **Resumen** separa entradas y salidas por vía y añade el desglose del saldo
  del periodo. `GET /api/cuentas/<id>/movimientos` devuelve esa lista completa
  con `saldo`, `dia`, `pendiente` y `orden`.

---

## [5.8.0] — 2026-11-21

Herramientas nuevas: simular una compra, comparar activos, equivalencias entre
divisas y activos, y calculadoras propias creadas desde la página.

**Esquema de base de datos:** no lo toca (sigue en el **41**).

**Al actualizar:** nada que hacer.

### Añadido

- **Herramientas › Cartera › Simular compra.** Cómo quedaría una posición si
  compras más o la abres: unidades que entran por lo invertido, precio medio
  nuevo, peso en la cartera (con aviso a partir del 20 %) y rentabilidad
  latente. En automático, la posición, el precio y el valor de la cartera salen
  de lo guardado y basta con poner el importe; en manual se escribe todo, para
  un activo que no tienes o para probar otras cifras. No guarda nada. Para
  ello, `GET /api/activos/rendimiento-batch` devuelve también `participaciones`
  y `precioMedio` de cada activo, sin redondear a céntimos.

- **Herramientas › Mercado › Equivalencias.** Lista de divisas y activos
  (acciones, ETF, cripto, metales...) en la que escribes la cantidad de
  cualquiera y ves cuánto equivale de todos los demás, como en una app de
  cambio de divisas. Los activos de tu cartera se añaden de uno en uno o todos
  de golpe con «Añadir toda la cartera»; cualquier otro, con el buscador de
  tickers, y las divisas, desde su desplegable. A la izquierda, la tabla (con
  desplazamiento horizontal, que también se arrastra con el ratón, y el nombre
  fijo):
  cantidad, precio y variación del periodo, del día y del año. A la derecha, el
  rendimiento en % de todos en el mismo gráfico, de 1 día a 5 años, y las
  estadísticas y la variación por periodo del que pulses. La tabla y el
  gráfico tienen un botón «Ampliar» que los abre a casi toda la ventana
  (se cierran con «Reducir», Escape o pulsando fuera). Todo en la moneda
  base de Ajustes, con el tipo de cambio incluido. Puedes tener varias listas
  comparativas (hasta 20, por ejemplo «Cripto» y «Divisas»), cada una con su
  nombre, sus elementos y sus cantidades: se eligen y se crean desde un menú
  desplegable, y la activa se renombra o se borra con los botones de al lado. Las listas se guardan en el navegador.
- **Herramientas › Mercado › Comparar activos.** Solapa en un mismo gráfico de
  dos a ocho activos (por ejemplo, NVIDIA y AMD): de tu cartera o por ticker,
  escrito a mano o buscado con TradingView, Finnhub, EODHD, Yahoo Finance o
  Alpha Vantage, los mismos buscadores del alta de activo. Se ven en % desde el
  primer día común o en precio con escala logarítmica, de 6 meses a todo el
  histórico, con una tabla de rentabilidad, CAGR, volatilidad anual y caída
  máxima de cada uno y la correlación entre sus rendimientos diarios. El
  histórico sale del feed de TradingView; los tickers de otras APIs se traducen
  como en el gráfico de la ficha, y el que no tenga velas se marca tachado en la
  lista. Se pueden tener hasta 20 listas con nombre (por ejemplo,
  «Semiconductores» y «Cripto»), que se eligen en un desplegable con el número
  de activos de cada una. «+ Nueva lista» va el primero, a la izquierda del
  desplegable, y la lista elegida se renombra con el lápiz y se borra con la
  papelera. Al cambiar de lista se compara sola. Las listas se guardan en el
  navegador.
- **Herramientas › Propias › Nueva herramienta.** Crea tus calculadoras desde
  la propia página, sin escribir código: título, los campos que se piden
  (etiqueta, unidad y valor por defecto) y los resultados, cada uno con una
  fórmula como `gastoAnual / (tasa / 100)` y su formato (número, moneda o
  porcentaje). Se editan y se borran desde su cabecera. Las fórmulas admiten
  `+ - * / ^`, paréntesis y `min`, `max`, `abs`, `round`, `sqrt`, `pow`, `ln`,
  `log`, `exp`, `floor` y `ceil`; se comprueban al guardar y se calculan con un
  analizador propio, nunca con `eval`. Son comunes a todos los portfolios y se
  guardan en `ajustes.json`, así que entran en las copias de seguridad y en
  las exportaciones. La categoría **Propias** se ve siempre, aunque no haya
  ninguna herramienta, y las de fichero de `herramientas-extra/` siguen igual.
  API: `GET/POST /api/herramientas-propias` y `PUT/DELETE /api/herramientas-propias/<id>`.

### Cambiado

- **Movimientos pasa a Mi dinero.** En el menú va junto a Gastos e Ingresos en
  vez de en Banco, y se enciende y apaga con el módulo de Gastos.
- **Activos › Paneles:** los botones de la barra usan el tamaño de letra del
  resto de la interfaz (`0.82rem` en vez de 17 px fijos).

---

## [5.7.1] — 2026-11-18

Remata el HTTPS de la 5.7.0 en iPhone y en el Atajo de iOS.

**Esquema de base de datos:** no lo toca (sigue en el **41**).

**Al actualizar:** nada que hacer en el servidor. En el iPhone, si el Atajo
se hizo a mano o duplicando el de HTTP, revisa que **todas** sus acciones
«Obtener contenido de» lleven la cabecera `X-Atajo-Token`; lo más seguro es
volver a descargarlo desde Ajustes › API.

### Añadido

- **HTTPS: guía de instalación en iPhone e iPad paso a paso.** Descargar con
  Safari, instalar el perfil, activar la confianza en Ajustes › General ›
  Información › Ajustes de confianza de certificados y comprobarlo en Safari,
  con qué mirar si el Atajo sigue diciendo que el certificado no es válido
  (hora automática, perfil de otro servidor). En el panel, en la documentación
  y en la guía del Atajo.
- **Atajo de iOS: qué hacer si se salta la base de datos.** Si pasa directo a
  «¿Gasto o ingreso?», la lista de bases de datos ha llegado vacía porque el
  servidor contestó con un error: casi siempre falta `X-Atajo-Token` en un
  Atajo duplicado o hecho a mano. La documentación explica cómo verlo con
  «Vista rápida» y por qué el Atajo descargado no se salta nada (se para y
  enseña el error).

### Cambiado

- **Ajustes › API: el Atajo se monta a mano.** Desde iOS 15 no se puede importar
  un atajo sin firmar (ya no existe «Permitir atajos no fiables»), y el panel
  seguía mandando a activarlo. Ahora el paso «Instalar en el iPhone» lo explica
  y abre la receta manual, que lleva un botón para copiar el token;
  «Descargar» queda para quien lo firme en un Mac (`shortcuts sign`).
- **HTTPS: con el HTTPS activo el puerto y los nombres quedan fijos.** Los
  campos se bloquean y el servidor responde 409 (`POST /api/tls/puerto`, o
  `POST /api/tls` con otra lista): el certificado, los aparatos y el Atajo ya
  usan esa dirección. Para cambiarlos, se desactiva antes el HTTPS.

---

## [5.7.0] — 2026-11-18

Se perfecciona el HTTPS: va en su propio puerto y el de siempre sigue en HTTP,
así que un certificado que deja de valer ya no deja a nadie fuera.

**Esquema de base de datos:** no lo toca (sigue en el **41**).

**Al actualizar:** `./docker-update.sh` pasa el puerto principal del 5050 al
5080 y publica el del HTTPS (5443). Cambian las direcciones: actualiza los
marcadores y vuelve a descargar el Atajo de iOS desde Ajustes › API.

### Añadido

- **HTTPS en su propio puerto; el de siempre sigue en HTTP.** Activar el HTTPS
  ya no convierte el puerto principal en `https://`: el HTTPS va aparte, en el
  **5443** de fábrica, y el principal sigue en claro, así que un certificado
  que deja de valer no deja a nadie fuera. El puerto del HTTPS se elige en
  Ajustes › HTTPS (`POST /api/tls/puerto`) y se publica al ejecutar
  `./docker-update.sh`, que lo lee de `data/tls/estado.json`
  (`CADDY_HTTPS_PORT`); hasta entonces el panel avisa de que está pendiente. Si
  otro servicio del servidor ya usa ese puerto, los scripts buscan el siguiente
  libre y lo avisan. «Probar el puerto» comprueba desde el servidor si escucha
  y lleva a la aplicación (`GET /api/tls/puerto/prueba`), y un enlace lo abre
  desde el aparato. Por el puerto en claro con el HTTPS activo la sesión es
  aparte (cookies con sufijo `_http`, sin `Secure`); las del HTTPS siguen
  `Secure`. Con el HTTPS de Ajustes ya no se manda HSTS, que rompería el puerto
  en claro al entrar por nombre.
- **HTTPS: la comprobación del certificado va en el mismo puerto del HTTPS.**
  Desaparece el 9443 (`CADDY_PREP_PORT`): antes de activar, el puerto del HTTPS
  sirve solo la página de prueba, y después la aplicación. «Comprobar en este
  aparato» pide en modo `no-cors`, que vale para las dos.

### Cambiado

- **Puerto principal por defecto: 5080 en vez de 5050.** `docker-update.sh`
  migra una sola vez el `PORT=5050` del `.env` al 5080, salvo que otro servicio
  del servidor ya lo use (entonces avisa y lo deja). Para volver al 5050, pon
  `PORT=5050` en el `.env`: no se vuelve a migrar. **Al actualizar:** cambian
  las direcciones (`http://IP:5080`, y con HTTPS `https://IP:5443`); actualiza
  los marcadores y vuelve a descargar el Atajo de iOS desde Ajustes › API.
- **HTTPS: «Descargar certificado» no descarga hasta haberlo emitido.** Una CA
  de un intento anterior se podía instalar sin certificado para tus
  direcciones; ahora el botón sale apagado y, al pulsarlo, pide emitirlo.
- **HTTPS: «caduca en 0 días» ya no asusta.** Caddy emite certificados de horas
  y los renueva solo; el panel lo dice así en vez de contar días.

### Corregido

- **HTTPS: «Emitir el certificado» desaparecía con la CA ya creada.** Si la raíz
  de Caddy existía de un intento anterior pero no había nombres guardados, el
  panel escondía «Emitir» y ofrecía comprobar y activar; la comprobación pedía
  pulsar un botón que no estaba y el puerto 9443 rechazaba la conexión. Ahora
  «Emitir» sale mientras no haya un certificado emitido para algún nombre.

---

## [5.6.0] — 2026-11-17

**Esquema de base de datos:** no lo toca (sigue en el **41**).

### Añadido

- **Escala del eje de precios en los gráficos de línea**, como en TradingView:
  arrastrar el eje vertical estira o comprime la línea, arrastrar el eje de
  fechas estira o comprime los meses, arrastrar dentro del gráfico lo desplaza,
  doble clic en un eje, **Centrar** (arriba a la derecha) o **AUTO** vuelve a
  la escala automática y **LOG**
  alterna entre lineal y logarítmica
  (se recuerda por gráfico y solo sale con todos los valores positivos).
- **Detalle de cada compra y venta en el gráfico del activo**: el tooltip de
  cada punto da además lo invertido o vendido en euros y su peso sobre el total
  de la cartera de hoy. Pulsar un punto fija su detalle en pantalla (se pueden
  fijar varios; volver a pulsarlo lo suelta) y **Ocultar detalles**, arriba a
  la derecha junto a **Centrar**, los quita todos. Las fichas fijadas se apartan
  para no pisarse. El eje de precios lleva más cifras, a la misma distancia
  también en **LOG**, y el gráfico es algo más bajo para que se vea entero.
- **Herramientas › Fiscal › Compensar pérdidas**: simula vender cada posición
  en pérdidas al último precio guardado, una a una y todas juntas, y da la
  cuota del ahorro que ahorrarías este año, la pérdida que pasaría a años
  siguientes y desde qué fecha podrías recomprar sin que la regla de los dos
  meses (un año en cripto) la bloquee. Mismo FIFO que Ventas; no guarda nada.
- **Herramientas › Fiscal › IRPF del ahorro**: previsión de la cuota de la base
  del ahorro de un ejercicio con ventas, dividendos e intereses, con la
  compensación cruzada del 25 % del art. 49 LIRPF y los saldos negativos de
  años anteriores. Solo la usa esta herramienta: Ventas y el informe de la
  Renta no cambian.
- **Herramientas › Fiscal › Doble imposición**: reparto de la retención en
  origen de un dividendo extranjero entre lo que se deduce en la Renta, lo
  reclamable al otro país y lo que se pierde (art. 80 LIRPF).
- **Herramientas › Proyección › Independencia financiera**: patrimonio objetivo
  según tus gastos y tu tasa de retirada, y cuánto tardas en llegar. El
  patrimonio actual se puede cargar de **Mi dinero › Patrimonio**.
- **Herramientas › Proyección › Desacumulación**: cuánto dura un capital con
  retiradas que suben con la inflación, y la retirada que no lo agota nunca.
- **Herramientas › Proyección › Monte Carlo**: miles de trayectorias con
  rentabilidad y volatilidad dadas (o las de tu cartera): mediana, percentiles
  10 y 90 y probabilidad de acabar por debajo de lo aportado.
- **Herramientas › Proyección › Rentabilidad real**: lo que gana de verdad una
  cuenta remunerada, letra o bono tras el IRPF y la inflación (Fisher exacta).
  La inflación siempre la escribe el usuario.
- **Herramientas › Cartera › Tamaño de posición**: unidades a comprar para no
  perder más del porcentaje de la cartera elegido si salta el stop, con peso en
  la cartera y ratio beneficio/riesgo. El capital se puede cargar de la cartera.
- **Herramientas › Cartera › Recuperar una caída**: subida necesaria para
  recuperar una pérdida (comisiones incluidas) y años a una rentabilidad dada.
- **Herramientas › Cartera › DCA o todo de golpe**: con las velas reales de un
  activo, compara invertir todo de una vez frente a aportaciones mensuales, y
  en cuántas ventanas de su historia ganó cada estrategia.
- **Herramientas › Mercado › Ratio entre dos activos**: el ratio de cualquier
  pareja de tickers frente a su historia (media, percentiles, z), por periodos.
  Oro/Plata y Oro/Bitcoin siguen como accesos directos.
- **Ajustes › Apariencia › Idioma**: la interfaz en español o en inglés,
  independiente de los formatos de número y fecha. Traducción parcial: por
  ahora la cabecera, el menú, el panel lateral y Ajustes › Apariencia; el resto
  de pantallas sigue en español. Ajuste global nuevo `idioma` (`es`/`en`) en
  `/api/settings`. Los textos están en `js/locales/` y el idioma de respaldo es
  el español.

### Corregido

- **Formato de números**: con 1,234.56 o 1 234,56 elegido en Ajustes, varias
  pantallas (Fundamentales, Sentimiento, Mapas, Herramientas, Cripto, Cuentas,
  Planes, alertas…) seguían escribiendo los números a la española. Ahora todas
  respetan el ajuste.
- **HTTPS: el certificado no se presentaba al entrar por IP.** Un navegador que
  entra por `https://192.168.1.50:5000` no manda SNI y Caddy, dentro de Docker,
  buscaba el certificado de la IP del contenedor: cortaba el handshake (`no
  certificate available`) en el puerto de siempre y en el de comprobación, así
  que la CA parecía mal instalada aunque estuviese bien. Ahora se entrega el
  certificado de la IP de la LAN (`default_sni`).
- **HTTPS: el vigilante daba la aplicación por caída con el HTTPS activo.**
  Sondea `https://caddy:<puerto>` y ese nombre no tiene certificado; ahora Caddy
  presenta el de la LAN (`fallback_sni`) y el vigilante lo valida contra la CA.
- **HTTPS: avisos de `certutil` en el log de Caddy** al emitir el certificado.
  Intentaba instalar su CA en el propio contenedor, que no la usa; ya no
  (`skip_install_trust`). La CA se sigue instalando en cada aparato desde
  Ajustes.
- **HTTPS por la VPN en iPhone e iPad.** Por IP solo puede presentarse el
  certificado de una, así que una segunda IP daba aviso de certificado. Ahora
  la recomendación es usar la misma IP de la LAN también por la VPN del router
  (que ya enruta hacia ella, sin tocar su configuración) y en el Atajo. El panel
  de HTTPS avisa si la lista lleva más de una IP y la guía de instalación lo
  explica; `GET /api/tls` devuelve `ipLan` y `nombrePorDefecto`.
- **HTTPS: instalar el certificado en Windows con Vivaldi, Chrome o Edge.** La
  guía propone un único comando (`certutil -user -addstore Root …`, sin
  administrador) que lo deja siempre en «Entidades de certificación raíz de
  confianza», en vez del asistente, que lo dejaba en *Personal*. Y avisa de
  que hay que cerrar el navegador del todo tras instalarlo: Chromium no ve la
  CA nueva hasta reiniciarse y la comprobación seguía fallando.

---

## [5.5.0] — 2026-11-16

**Esquema de base de datos:** sube al **41** (antes el 31); añade las tablas
`hipotecas`, `financiaciones` y `microcreditos` (se crean solas al arrancar), columnas nuevas en
`financiaciones` y `mensualidades` (`financiacion_id`) y las columnas `*_cent`
de importes en céntimos (ver «Cambiado»). Al migrar se guarda
copia previa; para deshacerlo, imagen anterior y restaurar esa copia.

### Añadido

- **Ajustes › Datos › Exportar como ZIP**: casilla **Incluir wallets y claves
  públicas**, junto a **Incluir APIs**, para llevar las wallets de Cripto ›
  Seguimiento (propias y ajenas, libreta, tokens y catálogo) sin tener que
  incluir las claves de API. La contraseña es opcional: sin ella van en claro.
  Las explicaciones de las dos casillas pasan a un botón **?**.
- **Ficha del activo › Gráfico › Estacionales**: modo nuevo que superpone los
  años del activo sobre un eje de enero a diciembre, cada uno en % desde el
  cierre del anterior, con tooltip de todos los años en el día señalado (el %
  y el precio de ese día, en la divisa del ticker). Un
  botón por año permite elegir cuáles se ven; por defecto, los cinco más
  recientes, y la elección se recuerda. Escala lineal o logarítmica, para que
  un año extremo no aplaste al resto. Usa las velas diarias de TradingView con todo el histórico del feed
  (ruta nueva `GET /api/market/historico?symbol=`, con la divisa de cotización);
  sin ticker, el histórico propio en euros.
- **Ficha del activo › Gráfico › Estacionales**: botones **Gráfico** y **Tabla**;
  la tabla es el rendimiento mensual por años con velas mensuales de TradingView.
- **Ficha lateral › Estacionales**: pulsar el minigráfico abre un popup grande
  con el gráfico de todos los años y la tabla mensual, alternables como en
  TradingView; sustituye al modal que solo tenía la tabla.
- **Ficha del activo › Mercado**: pestaña nueva con capitalización, volumen,
  FDV y suministro (circulante, total y máximo) en cripto, y los derivados del
  perpetuo USDT de Binance (precio de marca, base, tasa de financiación,
  interés abierto y volumen de futuros). Acciones, ETF, índices y materias
  primas enseñan capitalización o patrimonio, volumen y fundamentales. Todas
  llevan rendimiento, rango, volatilidad y tendencia técnica. Un par de
  exchange se resuelve a su moneda base con el propio scanner, sin listas de
  activos. Ruta nueva: `GET /api/market/ficha`. Sin clave de API y sin cambios
  de esquema.
- **Dividendos reinvertidos**: un cobro de dividendo puede marcarse como
  reinvertido, con las participaciones compradas y el precio. La ficha del
  activo muestra esa compra como «Reinvertido» y entra en la posición y en el
  FIFO como una compra más. La compra se regenera desde el dividendo en cada
  guardado (del dividendo o de la ficha), se mueve con el activo si se
  renombra y su precio se convierte si el activo cambia de divisa. Al
  renombrar un activo, sus dividendos pasan ahora al nombre nuevo. Esquema 40:
  columnas `reinvertido`, `reinv_participaciones` y `reinv_precio` en
  `dividendos`, y `reinvertido` en `activo_rows`. Un dividendo reinvertido no
  suma al saldo de la cuenta que cobra los dividendos, y Métricas tiene una
  sección nueva, «Dividendos reinvertidos», con indicadores, histórico por
  año, resumen por instrumento y lista de reinversiones.
- **Mi dinero › Patrimonio**: página nueva con el patrimonio neto, lo que se
  tiene (inversiones, cuentas, renta fija y bonos sin vencer) menos lo que se
  debe (hipotecas, compras financiadas y microcréditos), con el desglose de
  cada lado. Una deuda que no se puede calcular queda fuera del total y se
  avisa. La vista muestra el endeudamiento, la composición de cada lado en una barra,
  el peso de cada partida (sobre los importes positivos) y grupos plegables con las
  partidas a cero resumidas; respeta el modo privacidad. Ruta nueva:
  `GET /api/patrimonio`. No incluye todavía gráfico de
  evolución.
- **Hipotecas › Simular amortización anticipada**: compara la hipoteca actual
  con un pago hipotético reduciendo el plazo o reduciendo la cuota (cuota tras
  el pago, cuotas restantes, fecha de fin, intereses pendientes y ahorrados), sin
  guardar nada. Ruta nueva: `POST /api/hipotecas/<id>/simulacion`.
- **Mi dinero › Calendario**: nuevo filtro «Vencimientos» con los vencimientos
  de renta fija y bonos (capital más intereses netos). No entran en el balance
  porque son capital que vuelve. Las cuotas de hipotecas, compras financiadas y
  microcréditos ya salían como mensualidades.
- **Dividendos › Ingresos pasivos**: resumen de los últimos 12 meses (cobrado,
  media mensual) y rentabilidad sobre coste por activo y global. La proyección
  a 12 meses es lo cobrado en el último año. Ruta nueva:
  `GET /api/dividendos/resumen`.
- **Ajustes › Exportar a CSV**: descarga gastos e ingresos (por año),
  dividendos, operaciones y cuentas con saldos en CSV para Excel (separador
  «;», BOM UTF-8, texto a salvo de fórmulas). Ruta nueva:
  `GET /api/exportar/<módulo>.csv`.
- **Mi dinero › Hipotecas**: cuadro de amortización y métricas de cada hipoteca,
  a plazo fijo o variable. En variable el Euríbor se introduce por revisión
  (anual o semestral) y la cuota se recalcula sobre el capital pendiente.
  Admite amortizaciones anticipadas (reducir cuota o plazo) y enseña los
  intereses que ahorran. Rutas nuevas: `GET`/`POST /api/hipotecas`.
- **Mi dinero › Compras financiadas**: compras a plazos con entrada, número de
  cuotas, TIN (o sin intereses), cuotas pagadas y restantes, fecha de fin y
  tiempo restante. Rutas nuevas: `GET`/`POST /api/financiaciones`.
  Cada compra se cobra como una mensualidad con la etiqueta «Financiada»: elige
  cuenta y día de cobro, descuenta cada mes en su cuenta y suma en métricas y
  calendario (las cuotas las genera el servidor y no se editan en Mensualidades).
  Incluye detalle con el calendario de cuotas, pagos anticipados (acortar plazo
  o bajar cuota), categoría y tarjetas con total pagado, coste total e intereses.
- **Mi dinero › Microcréditos**: préstamos pequeños y de corta duración, en
  pago único (importe más comisión) o en cuotas mensuales. Calcula el coste, la
  TAE equivalente, los días que faltan para el vencimiento y avisa de los
  vencidos sin devolver; los de cuotas llevan calendario. Rutas nuevas:
  `GET`/`POST /api/microcreditos`.
- **Hipotecas y microcréditos en Gastos y Ahorro**: ambos piden cuenta, día de
  cobro y categoría, y cada cuota o pago se cobra como una mensualidad (etiquetas
  «Hipoteca» y «Microcrédito»), igual que las compras financiadas. Ahorro gana
  la tarjeta «Pagos de deudas», que desglosa lo que se va en hipotecas, compras
  financiadas y microcréditos. La sincronización pasa a
  `stores/deudas_mensualidades.py`, que sustituye a `financiaciones_mensualidades.py`.
- **Mi dinero › Pagos fraccionados**: vista de solo lectura de los gastos que
  se pagan enteros y se reparten con otros, cada uno con tu parte, lo devuelto
  y lo pendiente, y el detalle de sus devoluciones.


### Cambiado

- **Wallets de seguimiento por portfolio.** Las wallets, su libreta, las
  carteras conocidas y las lecturas guardadas pasan de ser de la instalación a
  ser de cada portfolio (`API/portfolios/<id>/`). Las que había se asignan solas
  al portfolio activo en el primer arranque. Al borrar un portfolio, su carpeta
  de wallets se aparta a `data/deleted/`. Las claves de API y el estado de la
  vigilancia de Satoshi siguen siendo de la instalación.

- **Importes en céntimos enteros.** Los importes de gastos, ingresos,
  transferencias (cantidad y comisión), el saldo inicial de las cuentas, el
  importe y los doce importes mensuales de mensualidades e ingresos recurrentes,
  dividendos (total e impuestos), intereses de cuentas remuneradas, renta fija y
  bonos, hipotecas (capital), compras financiadas (precio y entrada),
  microcréditos (importe y comisión), ventas (valor y comisión de venta), trading
  (capital y ganancias), mercado privado, stablecoins (total y comisiones) y el
  núcleo de inversión (capital invertido, comisiones y total de la ficha, las
  operaciones y las conversiones, `valor_eur`) pasan de texto a `INTEGER` en céntimos (columnas `*_cent`), para que
  sumar y comparar no dependa de interpretar texto. La API sigue hablando en
  texto con el mismo formato, así que el frontend no cambia; la conversión vive
  en los stores (`core/centimos.py`).
  La migración es automática al arrancar (esquemas 35 a 39 y 41), con copia previa
  `pre-esquema-<versión>-a-41`: convierte lo que cabe exacto en céntimos y deja en su
  columna de texto lo que no (texto ilegible, más de dos decimales, otra divisa),
  que se sigue leyendo igual. Comprueba que la suma convertida coincide con la
  original; si no cuadra, revierte el paso y detiene el arranque.
  Una importación de JSON de una versión anterior también se convierte al
  importar. En dividendos, renta fija, bonos, ventas, trading, mercado privado,
  stablecoins y el núcleo de inversión solo se convierten las filas en euros (cada importe va en la divisa de su fila). Siguen en texto lo
  que necesita más de dos decimales (precios, cantidades de cripto,
  porcentajes, tipos de cambio y comisiones en cripto; staking, earn y
  `transacciones` solo tienen de esos), lo que está en otra divisa y las columnas calculadas de ventas
  (copia que se recalcula en cada lectura).
- **Finanzas › Intereses** abre en el año en curso, aunque todavía no tenga
  registros, en lugar del último año con datos. También al cambiar de cuenta o
  al borrar un año.

### Corregido

- Hacer una copia de seguridad sin `portfolios.json` ya no inicializa los
  portfolios por el camino: la lista de portfolios para volcar sus wallets se
  lee sin activar ninguno ni lanzar la copia de arranque.

---

## [5.4.0] — 2026-11-13

**Esquema de base de datos:** no lo toca (sigue en el **31**). Basta con volver a
la imagen anterior para deshacer la actualización. Ajuste nuevo opcional:
`[registros] archivo` (env `LOG_ARCHIVO`, por defecto `true`). Las listas de
Seguimiento se guardan en los ajustes del portfolio, no en una tabla nueva.

### Añadido

- **Gasto fraccionado**: un pago compartido (90 € entre tres) cuesta 90 € a la
  cuenta con la que se paga y solo 30 € a la categoría. Se registra tu parte en
  su categoría, lo adelantado a los demás en un tipo aparte («Pagos
  fraccionados») y lo que te devuelve cada persona como un ingreso en la cuenta
  donde llegó. El detalle del gasto enseña el total pagado y quién devolvió qué,
  y se edita con su propio formulario. En el historial de las cuentas los dos
  gastos salen como un solo movimiento, con el total que salió del banco y la
  categoría de tu parte. El Atajo no ofrece ese tipo entre las
  categorías.
- **Listas de Seguimiento**: selecciones con nombre de los activos que sigues
  (hasta 50 por portfolio), que se crean, renombran y editan desde un
  desplegable en Seguimiento. Sustituyen a las pestañas «Seguimiento» y
  «Nuevos», que pasan a verse con una lista. Los mapas de Activos › Paneles
  tienen un desplegable «Lista» (Portfolio o una de tus listas) y la barra
  lateral puede enseñar la lista elegida en vez de Portfolio. Si una lista se
  borra, el mapa y la barra vuelven a lo anterior.
- **Ajustes › Registro**: lee desde la aplicación el log de la web y del worker
  (últimas líneas, filtro por nivel, recargar y copiar), con indicación de si el
  registro en archivo está activo y de si el proceso corre en Docker. Cada
  proceso escribe además su salida en `logs/<proceso>.log`, con rotación (2 MiB
  y 3 copias), que web y worker comparten como volumen: no hace falta montar el
  socket de Docker. La salida estándar no cambia. Los errores no capturados del
  navegador llegan al log de la web, con un tope de 30 por minuto y un único
  envío por minuto de cada error repetido. Rutas nuevas: `GET /api/registro/estado`,
  `GET /api/registro/<proceso>` y `POST /api/registro/cliente`.
- **Ficha del activo › Gráfico**: ventana de fechas «Desde» y «Hasta» con
  calendario que señala los días con compras (verde) y ventas (rojo). Con
  ventana puesta manda sobre el rango y se vacía al cambiar de activo.
- **Métricas**: las tarjetas con muchas filas se pueden desplegar enteras con un
  botón en la esquina, en vez de recorrerlas con scroll.
- **Menú**: Planes y Alertas se reúnen en un grupo «Planificación». Siguen
  siendo módulos independientes y el grupo se oculta si se apagan los dos.

### Cambiado

- **Seguimiento**: la barra de filtros va siempre en una sola línea y solo los
  botones de fuente hacen scroll lateral, que también se recorre arrastrando
  con el ratón. Las cotizaciones se piden en paralelo, con un máximo de 4 a la
  vez, y las peticiones de entrada salen a la vez en vez de una tras otra.
- **Compresión gzip**: las respuestas dinámicas usan el nivel 3 y el tope sube
  de 3 a 12 MiB, de modo que `/api/history/by-type` de una cartera con años de
  snapshots viaja comprimido (de 4,4 MB a unos 300 KB).

### Rendimiento

Cifras medidas entre copias aisladas de la aplicación, con un ruido de ±30 %.

- **Navegar entre páginas ya no acumula listeners ni nodos DOM**: tras 40 ciclos
  de navegación se pasa de 1.005.768 nodos y 55.066 listeners a 8.409 nodos y
  400 listeners, y 20 clics de 363 ms a 1,2 ms. Los menús desplegables, el
  arrastre horizontal, el redimensionado de las tiras de tarjetas y los
  gráficos de Métricas retiran sus listeners al dejar de estar en pantalla.
- **Métricas**: las 42 gráficas se montan por trozos, cediendo el hilo entre
  ellos, y el montaje se cancela al salir de la página. La tarea más larga baja
  de unos 309 ms a 76-93 ms.
- **`GET /api/activos-serie-dia`**: una sola pasada FIFO para todos los días y
  lectura de snapshots con búsquedas por el índice existente en vez de agrupar
  cientos de miles de filas. En la cartera activa, periodo día de 671 a unos
  70 ms y periodo año de 1.218 a unos 105 ms.
- **Caché por foto de la base de datos** (`core/cache_foto.py`): el resultado se
  reutiliza mientras la base no cambie y se descarta con cualquier escritura.
  Se aplica a los lotes vivos de rendimiento, `/api/activos`,
  `/api/activos/rendimiento-batch`, `/api/gastos/todos` (de 77 a 2 ms) y
  `/api/cuentas/historico` (de 157 a 3 ms; se invalida también si cambia el tipo
  de cambio usado para los dividendos en otra divisa).
- **`/api/history/by-type` con todo el histórico**: el agregado se calcula en
  segundo plano al arrancar y al cambiar de cartera, y la primera llamada pasa
  de 1,1-1,7 s a unos 80-150 ms.

### Corregido

- **Menús desplegables**: dejaban un listener en el documento por cada visita a
  la página, con toda la página descartada retenida. Ahora se retiran solos.
- **Métricas › Evolución**: los listeners del gráfico anterior seguían
  disparándose tras repintar y daban un error en cada movimiento del ratón.

---

## [5.3.2] — 2026-11-12

**Esquema de base de datos:** no lo toca (sigue en el **31**). Basta con volver a
la imagen anterior para deshacer la actualización.

### Añadido

- **Mi dinero › Métricas**: ventana nueva con solo las métricas de gastos e
  ingresos (KPIs, gráficos por mes y por tipo, comparativa y saldo del mes), sin
  el filtro por categorías. La página Métricas conserva todo lo suyo y no
  comparte con ella la categoría elegida.
- **Métricas › Ingresos**: al pulsar una porción del gráfico «Por tipo» se
  abre la tabla con los ingresos de esa categoría, igual que ya hacía Gastos,
  con buscador, orden por columnas y total. Respeta el mes elegido.
- **Métricas › Gastos e Ingresos**: el total aparece en el centro de los
  gráficos de anillo y se recalcula al ocultar una categoría desde la leyenda.

### Corregido

- **Paneles › Mapa**: en «Hoy», cuando el proveedor da una variación de
  exactamente 0 % (cierre anterior igualado al precio: mercado cerrado o índice
  sin abrir), se usa la variación de la línea del gráfico en vez de tapar la
  subida o bajada que sí se ve. Con cualquier otro valor manda el % del
  proveedor.
- **Mapa del día**: fuera de «Hoy» las noches y los fines de semana se tratan
  como pausas normales del mercado y la línea se une en vez de partirse en un
  trozo por sesión. «Hoy» conserva los cortes por falta de datos.

---

## [5.3.1] — 2026-11-11

**Esquema de base de datos:** no lo toca (sigue en el **31**). Basta con volver a
la imagen anterior para deshacer la actualización. Ajuste nuevo opcional:
`[mercado] serie_mapa_ttl_segundos` (env `MERCADO_SERIE_MAPA_TTL`, por defecto
120).

### Añadido

- **Ahorro › Consejos de presupuesto**: botón con una lamparita en la ventana
  «Objetivo y presupuesto» con pautas genéricas de reparto de los ingresos
  según la regla 50/30/20, agrupadas en necesidades (vivienda, suministros,
  mensualidades y suscripciones, compras, transporte…) y deseos (comer fuera,
  ocio, ropa…), cada una con su rango en % y su equivalencia en euros sobre
  los ingresos medios. Avisa si el objetivo de ahorro queda por debajo del
  20 %. Son solo de referencia: no leen ni rellenan las categorías del
  usuario, que pone sus porcentajes a mano.
- **Ficha del activo › Gráfico con la cotización de TradingView**: la línea
  sale de las velas del ticker de TradingView del activo, el mismo que usa
  Paneles, pasadas a euros con el cambio de cada día si está en caché o con el
  de hoy. Ya no tiene huecos ni tramos con un precio por participación mal
  reconstruido a partir de los snapshots, y las compras y ventas anteriores al
  histórico propio tienen su punto en vez de quedar en «no hay histórico de esa
  fecha». El punto de cada operación va siempre sobre la línea; si su precio
  está entre el mínimo y el máximo de ese día, la línea pasa por él, y si no
  (comisiones dentro del precio, otro exchange) la línea no se dobla y lo pagado
  sigue en el tooltip. En «Mi posición» el valor se calcula con las
  participaciones y el coste de cada día, sin descontar comisiones; la nota al
  pie lo indica. Si el activo no tiene ticker o TradingView no responde, el
  gráfico sale de los snapshots como antes. Las velas comparten la caché de
  `[mercado] serie_mapa_ttl_segundos`.

### Cambiado

- **Categorías de inversión en Ahorro**: lo apuntado en ellas, también en
  mensualidades de esas categorías, ya no cuenta ni como gasto ni como ahorro:
  el ahorro es lo que queda en cuenta (ingresos − gastos − invertido) y lo
  invertido se enseña aparte. Vale para Ahorro y para la tasa de ahorro y el
  resumen anual de Métricas, que gana la columna y la serie «Invertido» para
  que gastado, invertido y ahorrado sigan sumando los ingresos.

### Corregido

- **Ahorro**: en el mes en curso los presupuestos en % se calculaban sobre lo
  cobrado hasta ese día. A mitad de mes, sin la paga entera apuntada, un 10 %
  de Mensualidades daba 52,50 € en la tabla (la ventana decía ≈ 79,50 €) y
  salía «Excedido» por los cargos de principio de mes. Ahora el mes en curso
  cuenta como mínimo con los ingresos medios del año, los mismos que usa la
  ventana; si ya se ha cobrado más, manda lo cobrado. Los meses cerrados no
  cambian.

## [5.3.0] — 2026-11-10

**Esquema de base de datos:** lo sube al **31** (tablas nuevas `alertas_reglas`,
`alertas_reglas_avisos`, `muestras_precio` y `muestras_cartera`; columna nueva
`ingresos_recurrentes.pagas_extra`, vacía en las filas que ya existen; ninguna
fila de las tablas existentes tocada). La migración se aplica sola al arrancar
y antes guarda la copia `data/backups/auto/<portfolio>_pre-esquema-28-a-31_*.db`.

### Añadido

- **Minigráficos del mapa de Paneles en Semana, Mes, Año y YTD**: hasta ahora
  solo «Hoy» llevaba línea. Cada casilla pinta la misma serie que el gráfico de
  la ficha del activo en ese rango (7D, 30D, 1A, YTD), con el máximo y el mínimo
  del periodo y fechas en el eje. `GET /api/activos-serie-dia` admite
  `?periodo=semana|mes|anyo|ytd`; sin él sigue siendo la serie de hoy.
- **Mi dinero › Ingresos recurrentes**: entrada propia en el menú, como
  Mensualidades, que abre Ingresos directamente en la vista de recurrentes con
  su selector de año. La vista gana un resumen con el ingreso de un mes normal,
  el del año y el de las pagas extra, una columna «Pagas extra» y un
  **calendario de cobros** del año (tabla o calendario, con el detalle del día
  al lado y las pagas extra marcadas).
- **Detalle de mensualidades e ingresos recurrentes**: pulsar una fila de la
  tabla (fuera del menú «···») abre un popup con cuenta, importe, frecuencia,
  día, próximo cobro, estado, coste o ingreso mensual y del año, la nota y la
  lista de cargos o cobros del año con su fecha, la cuenta de ese mes y las
  pagas extra marcadas. Desde ahí, «Editar» abre el formulario.
- **Pagas extra** en cada ingreso recurrente: añadidos puntuales con nombre
  (por defecto «Extra»), mes e importe, por ejemplo 1.000 € en junio sobre una
  nómina de 1.500 €. Se suman al importe de ese mes, así que cuentas, saldos y
  métricas los cuentan sin cambios; el ingreso mensual no los incluye y el anual
  sí. Se guardan en `ingresos_recurrentes.pagas_extra`.
- **Los ingresos recurrentes pasan de un año a otro**: al crear un año se copian
  los del año más cercano, con su ritmo de cobro y sus pagas extra (las pausadas
  siguen pausadas y sin cobros), y en el menú «···» hay «Copiar recurrentes de
  otro año». Un año sin recurrentes ofrece copiarlas desde la propia tabla.
- **Añadir año en Ingresos** usa un popup propio en vez del cuadro del
  navegador, con validación del año y propuesta del siguiente si el actual ya
  existe.
- **Herramientas › Mercado › Oro y plata**: valor de una cantidad de oro o
  plata en gramos, kilos u onzas troy (31,1035 g) según su pureza, elegida de
  una lista por metal (oro de 24, 22, 18, 14 o 9 k; plata fina, de ley 925, 900
  u 800), con onzas y gramos de metal puro y precio por gramo y por kilo. Funciona
  en los dos sentidos: se escribe el peso y sale el importe, o se escribe el
  importe y sale cuánto metal compra; todo se recalcula al escribir. El precio
  de la onza se carga en vivo de TradingView (`TVC:GOLD` / `TVC:SILVER`) al abrir
  la herramienta y al cambiar de metal, convertido a la moneda base, y se puede
  corregir a mano.
- **Mi dinero › Ahorro rediseñada.** Ahorro del periodo con su variación frente
  al mes anterior y a la media de 12 meses (enero se compara con diciembre del
  año anterior), medidor de la tasa frente al objetivo, gráfico de evolución
  mensual (un clic en un mes lo abre), resumen del año con mejor y peor mes,
  meses en objetivo y previsión a diciembre, vista «Año» comparada con el mismo
  tramo del año anterior, tabla de presupuesto con disponible, estado y
  variación por categoría (filtros «Con presupuesto» y «Excedidas») y
  observaciones automáticas. El presupuesto de cada categoría puede ser un % de
  los ingresos o un **importe fijo mensual** (`ahorroConfig.presupuestoEur`);
  la configuración anterior sigue valiendo tal cual.
- **Categorías de inversión en Ahorro**: en la ventana «Presupuesto» se ve la
  elegida y, con «Cambiar…», una segunda ventana permite marcar las categorías
  de Gastos en las que se aparta dinero para invertir
  (`ahorroConfig.categoriasInversion`). Lo apuntado en ellas, también en
  mensualidades de esas categorías, cuenta como ahorro y no como gasto en
  Ahorro y en la tasa de ahorro y el resumen anual de Métricas. Son categorías
  del propio usuario: no hay ninguna fija, no se toca ningún dato de Gastos y
  desmarcar una categoría deja todo como estaba.
- **Menú «Alertas»** entre Planes y Herramientas. **Todas las alertas** reúne
  todas las alertas de la cartera con filtros por tipo y activo, y a su lado
  una columna con el estado del bot de Telegram (sin configurar, silenciado o
  con avisos de alertas apagados), los cinco últimos avisos y qué vigila cada
  familia; **Últimos avisos** lista lo que ha saltado.
- Tipos de alerta nuevos, vigilados por el servidor aunque la web esté cerrada:
  caída y subida brusca en 15 min / 1 h / 4 h / 24 h, rentabilidad de la
  posición (% o €), precio frente al precio medio, sin cotización, valor total
  de la cartera, caída de la cartera y peso de un activo. Los de un activo
  admiten «todos los activos en cartera». No se desactivan al saltar: tienen
  enfriamiento, y los de nivel no repiten hasta volver a cruzar el umbral.
  Se evalúan cada `[avisos] reglas_intervalo_minutos` (5 por defecto, env
  `AVISOS_REGLAS_MINUTOS`).
- La pestaña «Alertas» de la ficha de cada activo permite crear todos los tipos
  por activo y enseña también las reglas generales que lo vigilan.
- Categorías nuevas en Ajustes › Telegram: «Caídas y subidas bruscas»,
  «Rentabilidad y precio medio» y «Valor y peso de la cartera». «Sin
  cotización» avisa con la de proveedores.
- El módulo «Alertas» se puede ocultar desde Ajustes › Módulos.
- **Mi dinero › Mensualidades**, entre Ingresos y Calendario: abre directamente
  la vista de mensualidades de Gastos, sin pasar por la tabla anual. Cambiar de
  año desde ahí se queda en las mensualidades.
- **Añadir año** en Gastos es un popup propio (antes, el cuadro del navegador)
  que sugiere el año siguiente y copia siempre, sin preguntar, las mensualidades
  del año más cercano: mismo importe, frecuencia, día y cuenta, con los cobros
  siguiendo el ritmo del año de origen (una trimestral de noviembre vuelve en
  febrero) y las pausadas, pausadas.
- Botón «Copiar las de AAAA» cuando un año no tiene ninguna mensualidad. Solo
  añade las que faltan: las que ya existen con el mismo nombre no se tocan.
- **Tipo de activo «Índices»** (S&P 500, IBEX 35…) en toda la aplicación:
  alta de activos y de Seguimiento, filtros de Activos, Vista general,
  Seguimiento, Métricas, Heatmap y Fundamentales, gráficos por tipo, informes,
  Paneles y Ajustes (decimales de precio y pausa fuera de horario de mercado).
  Los buscadores de TradingView, Yahoo, Finnhub y EODHD dan prioridad a los
  índices cuando se elige este tipo. El petróleo y el resto de materias primas
  siguen en Comoditis.
- **«Detectar automáticamente»** como opción por defecto del tipo al añadir un
  activo o un activo nuevo a Seguimiento: al elegir un ticker de la búsqueda se
  rellena el tipo según lo que dice la API (acción, ETF o fondo, cripto,
  materia prima o futuro, índice). Si no se puede saber (divisas, bonos,
  perpetuos…) se avisa y no se deja confirmar hasta elegirlo a mano.
- **Cotización de índices y CFD de brókers en TradingView**: el scanner que se
  usaba no incluye índices (`TVC:SPX`) ni la mayoría de CFD de brókers
  (`VANTAGE:SP500`, `CAPITALCOM:US500`), que salían «Sin cotización disponible»
  en la búsqueda y sin precio en el activo. Lo que el scanner no tiene se pide
  ahora al feed en tiempo real de los gráficos de TradingView (WebSocket, sin
  cuenta ni clave y sin dependencias nuevas), en una sola conexión para todos
  los resultados. El cruce calculado (`OANDA:XAUEUR`) queda como último recurso.
  En Seguimiento, un activo nuevo o editado se cotiza al guardarlo (antes no
  tenía precio hasta recargar la página) y, si cambia de ticker, deja de
  enseñar el precio del ticker anterior.
- **Reordenar las tarjetas de Seguimiento arrastrándolas**, como en Activos.
  El orden se guarda por portfolio en `prefs_<id>.json` (`seguimientoOrden`,
  lista de identificadores) y viaja en copias y exportaciones. Con un filtro
  activo solo se mueven las tarjetas visibles; lo añadido después va al final.

### Cambiado

- El minigráfico del día del mapa de Paneles se ciñe a la sesión de cada
  activo: lo que tiene horario de mercado ya no dibuja horas de línea recta
  antes de abrir y después de cerrar, y el eje rotula las horas de su sesión.
  El horario se deduce de la propia serie (un tramo plano de 90 min o más en un
  extremo es mercado cerrado; el rato con el servidor parado no cuenta), sin
  tabla por bolsa; la cripto conserva el día entero. Lo que tiene el mercado
  cerrado lleva la marca «Cerrado», y si no se ha movido en todo el día no
  dibuja línea.
- El desplegable de tipo de Seguimiento (añadir y editar) usa el mismo
  desplegable de la app que el resto de formularios, en lugar de la lista
  nativa del navegador.

### Corregido

- Los activos sin posición (Watchlist, Seguimiento) se quedaban sin minigráfico
  del día en el mapa de Paneles mientras la app estaba abierta. La pestaña guarda
  el punto al empezar cada hueco, antes que el hilo del servidor, y su ruta
  (`POST /api/portfolio/snapshot`) no guardaba sus precios; ahora sí.
- En Windows, el `TZ=Europe/Madrid` de `.env` ponía el proceso en UTC (la
  librería de C no entiende los nombres IANA): «hoy» empezaba a la 01:00 y los
  minigráficos del día perdían sus primeros puntos. Ahora en Windows se ignora
  ese `TZ` y se usa la zona del sistema; en Docker (Linux) no cambia nada.

## [5.2.0] — 2026-11-09

**Esquema de base de datos:** lo sube al **28** (columna `etiquetas` en `cuentas`). La
migración se aplica sola al arrancar y antes guarda la copia
`data/backups/auto/<portfolio>_pre-esquema-27-a-28_*.db`. Para deshacer la actualización,
vuelve a la imagen anterior y restaura esa copia.

### Añadido

- **Varias etiquetas por cuenta.** Una cuenta puede ser a la vez banco, broker, exchange…
  El tipo de siempre pasa a ser la etiqueta principal (ahora también se puede cambiar al
  editar) y las demás se marcan en «Otras etiquetas». Se ven en la tarjeta y en la
  ventana de la cuenta.
- **Histórico diario del saldo de cada cuenta** (`GET /api/cuentas/historico`). Gastos,
  ingresos y transferencias cuentan el día de su fecha; mensualidades e ingresos
  recurrentes, el día 1 de su mes; intereses y dividendos, el día de su fecha o el 1 si
  solo tienen mes. El último punto coincide con el saldo actual.
- **Movimientos de una cuenta** (`GET /api/cuentas/<id>/movimientos`): sus
  transferencias, gastos e ingresos.
- **Ventana de cada cuenta**, al pulsar su tarjeta, con pestañas: **Resumen** (entradas,
  salidas, neto y variación del periodo y la gráfica del saldo), **Ingresos y gastos**
  (con buscador y filtros por tipo, año y mes), **Transferencias** (con buscador; se
  crean, editan y borran desde ahí) y **Gráficos** (saldo y entradas/salidas por mes con
  la línea del neto). Periodos 1 mes, 3 meses, 6 meses, 1 año, YTD y Todo.
- **La web se reinicia sola si deja de estar sana.** Docker no reinicia un contenedor
  «unhealthy», solo uno cuyo proceso termina. Un supervisor (`python/admin/supervisor_web.py`)
  arranca gunicorn, pregunta a `/api/health` y, tras 6 fallos seguidos (unos 3 minutos),
  lo para para que Docker lo levante de nuevo. Se ajusta en `[gunicorn] salud_*` de
  `config.ini` (env `SUPERVISOR_*`). El contenedor web usa `init: true`.
- **Reciclado de workers de gunicorn** cada ~10.000 peticiones (`[gunicorn] max_requests`,
  env `GUNICORN_MAX_REQUESTS`), contra fugas de memoria lentas.
- **`/api/health` detecta tareas de fondo atascadas** cuando corren dentro de la web (sin
  el servicio worker): responde 503 con `fallo: "tareas"`.
- **El navegador se recupera solo de las caídas.** Los errores no capturados se avisan
  (como mucho uno cada 10 s) en vez de dejar la pantalla sin responder. Si el servidor o
  la red se caen, aparece «Sin conexión», se reintenta con espera creciente y la vista que
  falló se vuelve a abrir al volver (`js/core/recuperacion.js`).
- **Mi dinero › Movimientos.** Todas las transferencias entre cuentas, con filtros por año
  y por cuenta, búsqueda, el total y las comisiones del periodo y una tarjeta por cuenta
  con lo que entró y salió. Se crean, editan y borran con los mismos modales de Cuentas.
- **Mi dinero › Cuenta remunerada.** Lo que entra en cada cuenta remunerada sin ser una
  aportación: intereses y dividendos cobrados en ella, con el acumulado del año y la tabla
  de movimientos. Es de solo lectura.
- **Minigráfico del día en los mapas de calor de Paneles.** Cada baldosa lleva la línea
  de hoy, de 00:00 a 24:00, que se completa a lo largo del día y se refresca sola. Sale de
  los snapshots, con una sola consulta para toda la cartera.
- **Vista previa de TradingView en los mapas de calor** (Análisis y Paneles): al pasar
  por una baldosa con símbolo se ve su gráfico en lugar del tooltip.
- **Los widgets de Paneles se estiran casi sin saltos.** La rejilla se parte en pistas
  finas; los tamaños se guardan en columnas y filas con fracciones, así que los paneles
  guardados y las plantillas no cambian.
- **Cambiar de ventana es más rápido.** El HTML de cada ventana se descarga una vez por
  pestaña y las demás se precargan cuando el navegador está libre
  (`js/core/cache-paginas.js`). Las lecturas a la API de una lista blanca de rutas se
  guardan unos segundos en memoria, y cualquier escritura vacía esa caché
  (`js/core/cache-api.js`).

### Cambiado

- **Una sesión dura como mucho 30 días desde el login** (`[seguridad] sesion_maxima_minutos`
  pasa de 0 a 43200, env `SESION_MAXIMA_MINUTOS`). La cookie dura 365 días, y sin tope
  una cookie robada seguía valiendo hasta un logout o un cambio de contraseña. Al
  actualizar, las sesiones abiertas hace más de 30 días piden volver a entrar. 0 vuelve
  al comportamiento anterior.
- **Ventana Cuentas rehecha.** Arriba, el total en cuentas, la variación en el año, las
  comisiones pagadas y el número de cuentas. Una tarjeta por cuenta con su saldo, la
  variación en el año, una miniatura del saldo del año y su peso en el total; con muchas
  cuentas solo hace scroll la rejilla de tarjetas. A la derecha, la evolución del dinero
  total con su propio selector de periodo.
- La tabla de todas las transferencias y la tira de años salen de Cuentas: las de cada
  cuenta están en su ventana. El CSV y el gráfico de movimientos del menú ··· abarcan
  ahora todos los años.
- **Código reorganizado, sin cambios de comportamiento.** `paneles.js`,
  `wallets-seguimiento.js`, `herramientas.js` y `metricas-flujos.js` se parten por
  secciones en ficheros `<nombre>-<parte>.js` que se cargan seguidos desde `index.html`.
  La lectura y escritura de `ajustes.json` y de los `prefs_<id>.json` pasa de
  `routes/ajustes.py` a `stores/ajustes_store.py`, así que las rutas ya no importan
  unas de otras.

### Eliminado

- Funciones sin ningún uso: `planFechaADate`, `planFormatearFecha`, `planHoy` y
  `planDiasEntre` (`planes.js`), `cntVinculosTexto` (`cuentas.js`), `cuantizarCantidad`
  (`core/fifo.py`), `_columna` (`routes/activos.py`), `_readFirstApiKey`
  (`stores/app_data.py`), `updateAssetMarketData` (`stores/asset_store.py`) y
  `cuentasDeTipo` (`stores/cuentas_store.py`).

### Corregido

- **Minigráfico del día en las baldosas de Paneles sin posición.** Los activos sin
  participaciones y las entradas propias de Seguimiento se quedaban sin línea (ni máximo
  y mínimo), porque el histórico por activo solo guarda el valor de la posición. El hilo
  de snapshots cotiza ahora también lo que no está en cartera y guarda su precio en
  euros en la tabla nueva `asset_price_snapshots` (se crea sola, sin subir el esquema;
  solo conserva dos días). Cuesta una cotización más por cada uno de esos activos en
  cada snapshot. La línea empieza a llenarse desde la actualización.
- **Un fallo al guardar un snapshot ya no pierde ese punto.** El hilo del servidor
  libera el hueco horario que había reservado y lo reintenta una vez, sin entrar en
  bucle si el fallo persiste.
- **El escucha de Telegram no se cae** con un `config` ilegible ni con un mensaje sin
  `update_id` válido.
- **La suite de pytest escribía en los datos reales.** Un test importaba por
  `/api/import/json` sin aislar los datos y en cada ejecución dejaba una copia en
  `data/pre_restore/` y reescribía `ajustes.json` y los `prefs_*.json` de quien la
  lanzaba. Además del arreglo del test, `tests/conftest.py` apunta ahora `data/`, `API/`
  y `logs/` a una carpeta temporal antes de importar nada, así que un test mal aislado
  ya no puede tocarlos. Las carpetas de `data/pre_restore/` que dejaron ejecuciones
  anteriores se pueden borrar a mano.

## [5.1.2] — 2026-11-06

**Esquema de base de datos:** no lo toca (sigue en la **27**). Para deshacer la
actualización basta con volver a la imagen anterior.

### Añadido

- **Rango YTD en el gráfico de cada activo.** Muestra desde el 1 de enero del año en curso.
- **Cripto gastada en comisiones.** La tarjeta «Comisiones» del panel lateral muestra, bajo
  los euros, la cantidad gastada en la propia cripto. «Participaciones por origen» la
  enseña en una porción roja, con un tamaño mínimo para que se vea aunque sea muy pequeña.

### Corregido

- **Gráfico del activo.** La línea ahora pasa por el momento de cada compra y venta, en
  vez de dejar la marca flotando. El eje de tiempo se ajusta al tramo con datos, sin dejar
  vacío el lado izquierdo, y sus fechas dependen de lo que se ve y no del rango elegido.
  Las marcas del primer punto ya no salen cortadas.

- **Comisiones pagadas en cripto en la ficha del activo.** El valor de la cripto perdida en
  comisiones (de red, o de una venta) cuenta ahora en «Comisiones» y en el invertido bruto,
  a su coste de compra. El invertido neto y el precio medio no cambian; el P/L del panel
  lateral y el rendimiento de la Vista general, sí: ahora incluyen esa pérdida. Las dos
  cifras de la ficha se rotulan «G/P sin comisiones» y «P/L con comisiones».
- **Pestaña «Todos».** Incluye las transacciones, y «Participaciones por origen» suma lo
  mismo que la cantidad en cartera aunque haya ventas, comisiones o envíos.

- **Comisión del exchange.** La de red se añadía encima, aunque el exchange ya la paga
  con lo que cobra, y la posición quedaba por debajo de lo recibido en la wallet. Ahora
  se indica el total que muestra el exchange y la aplicación lo reparte entre la comisión
  de red y el resto, y resta ese total. Las transacciones que aún tengan guardada la suma
  antigua se corrigen solas al abrir la aplicación, en cada portfolio.
- **«Marcar también la otra dirección como mía».** Se desmarcaba sola según el camino:
  «Aplicar comisión» la ignoraba y, en las transacciones fuera de las 10 últimas de la
  wallet, la ventana seguía mostrando la dirección como sin identificar. Si luego se
  aplicaba la comisión, la dirección salía de la libreta. Ahora lo que se ve es lo que se
  guarda con cualquier botón y, si la transacción ya es «Entre mis wallets», se guarda al
  cambiarla.

### Cambiado

- **La otra dirección ya no se da por tuya sin pedirlo.** La casilla sale desmarcada salvo
  que la dirección ya sea tuya, para no dar de alta sin querer la de un exchange.
- **Color de la línea del gráfico.** Usa siempre el acento del tema en lugar del color de
  cada activo.
- **Detalle de la transacción.** Pinchar fuera de la ventana ya no la cierra, para no
  perder lo escrito en la comisión o el apodo. Se cierra con «Cerrar» o con Escape.
- **Casillas.** Todas siguen ya el tema de la aplicación, incluidas las que quedaban con
  el aspecto del navegador en Ajustes, Carteras conocidas y el detalle de la transacción.

---

## [5.1.1] — 2026-11-05

**Esquema de base de datos:** no lo toca (sigue en la **27**). Para deshacer la
actualización basta con volver a la imagen anterior.

### Corregido

- **Puntos de compra y venta del gráfico.** Salían a la altura de la línea y a mediodía,
  así que una compra a 67.558 € podía verse en 71.702 € si el precio se movió ese día.
  En la vista de precio ahora salen al precio de la operación, convertido a euros si se
  hizo en otra divisa, y en el momento del día cuyo precio guardado más se le acerca. Dos
  operaciones del mismo día a precios distintos ya no comparten punto.
- **Orden de Transacciones.** Se perdía al repintar la tabla: cada repintado volvía al
  orden del servidor en vez de mantener el elegido.

### Cambiado

- **Comisión del exchange ya aplicada.** En el detalle del movimiento queda en solo
  lectura hasta pulsar «Editar», para no cambiarla sin querer.

---

## [5.1.0] — 2026-11-05

**Esquema de base de datos:** no lo toca (sigue en la **27**). Para deshacer la
actualización basta con volver a la imagen anterior.

### Añadido

- **Gráfico de cada activo.** La ficha tiene una pestaña «Gráfico» con el precio o el
  rendimiento de la posición, en euros o en %, con un punto verde en cada compra y uno
  rojo en cada venta. Rangos de 1 día, 7 días, 30 días, 1 año y todo el histórico, con
  los datos de cada punto al pasar el cursor. Sale de las valoraciones que guarda la
  aplicación, así que empieza en la primera guardada del activo y va en euros.
- **Sincronizar desde Transacciones.** Una opción del menú «···» importa de una vez los
  movimientos nuevos de todas tus wallets, sin abrir «Wallets enlazadas». Si una falla,
  las demás siguen y lo ya importado se conserva.

### Cambiado

- **Comisión del exchange.** Ya no sustituye a la de red. La comisión de red se muestra
  fija y la del exchange va en su propio campo: se suman en el total, que se resta de
  la posición. La de red no suma en Bitcoin con origen ajeno (es la de todo el lote) ni
  en tokens (se paga en otra moneda). También se puede indicar si el origen ya estaba
  marcado como tuyo: una dirección de exchange también puede serlo.
- **Transacciones bloqueadas.** Las filas importadas vienen de la blockchain: solo se
  les cambia la nota y, desde su detalle, la comisión del exchange y la clasificación.
  El servidor lo impone aunque llegue otra cosa. Solo se pueden eliminar si ya no queda
  una wallet propia enlazada de su red. Desaparece «Añadir transacción»; las filas
  escritas a mano que ya existan se siguen pudiendo editar o eliminar.
- **Direcciones en Transacciones.** «Wallet origen» y «Wallet destino» enseñan la
  dirección abreviada en lugar del nombre de la wallet, para que quepan junto al hash.
  El nombre y la dirección quedan en la información al pasar el ratón.
- **«Operaciones Spot» en todas las fichas.** La pestaña se ve siempre en la ficha de
  cualquier activo, aunque no tenga operaciones: en ese caso lo indica en lugar de
  desaparecer.
- **Menú Cripto.** «Conversiones» pasa a ir justo después de «Operaciones».

---

## [5.0.1] — 2026-11-05

**Esquema de base de datos:** no lo toca (sigue en la **27**). Para deshacer la
actualización basta con volver a la imagen anterior. Excepción: la primera
publicación de la 5.0.0 (commit `0256776`) iba con el esquema 26. Quien venga de
ella sube al 27 al arrancar y, para volver atrás, debe restaurar además el `.db`
que se guarda al migrar.

### Cambiado

- **Comisión del exchange.** El detalle de una transacción recibida tiene un apartado
  para indicar lo que cobró el exchange por la retirada: sustituye a la comisión de
  red en la fila y se resta de la posición. La transacción queda como «Entre mis
  wallets» sin marcar el origen como tuyo. La columna «Comisión red» pasa a llamarse
  «Comisión».
- **Detalle de un seguimiento.** Cada wallet es una tarjeta con sus datos, sus avisos
  y sus acciones. Las direcciones derivadas de sus claves públicas tienen apartado
  propio, con su número.

### Corregido

- **Comisión indicada con origen propio.** Una cantidad distinta de la de red constaba
  como pagada por ti. Ahora consta como indicada por ti.
- **Avisos de proveedores en falso.** Un corte de red de segundos mandaba por Telegram
  «no responde» y, al momento, «vuelve a responder». Ahora un proveedor debe llevar
  15 minutos fallando sin ninguna cotización buena para avisar
  (`[proveedores] aviso_margen_segundos`). La cuota agotada se sigue avisando al momento.

---

## [5.0.0] — 2026-11-04

**Esquema de base de datos:** sube al **27**. Al arrancar, las filas importadas de
una wallet que estaban como «recibida» pasan a «pendiente». Volver atrás exige
además restaurar el `.db` que se guarda al migrar. Las wallets y sus datos no van
en la base de datos, sino en `API/`.

**Por qué es mayor:** cambia la forma del despliegue. El stack gana un servicio,
`worker`, que se lleva las tareas de fondo de la web. `./docker-update.sh` lo crea
sin pasos manuales, pero deshacer la actualización ya no es solo volver a la
imagen anterior: hay que volver también al `docker-compose.yml` de la 4.9.0 (el
commit de esa versión) y ejecutar `docker compose up -d --no-build --remove-orphans`.
Con el compose nuevo, la imagen 4.9.0 ignora el argumento `worker` y arranca una
segunda copia de la web.

### Añadido

- **Wallets enlazadas, solo lectura** (Cripto › Transacciones › Wallets enlazadas).
  Bitcoin por dirección (Legacy, SegWit o Taproot), xpub/ypub/zpub o clave pública;
  Ethereum y BNB Smart Chain por dirección o clave pública; Solana y XRP. El formato
  se detecta solo y una clave privada o frase semilla se rechaza. **Sincronizar**
  importa los movimientos a Transacciones, incluidas las comisiones de red que no
  mueven la moneda y los tokens ERC-20/BEP-20 con activo o stablecoin del mismo
  símbolo. Direcciones y xpub se guardan cifradas en `API/wallets.key` y hace falta
  una `SECRET_KEY` aleatoria de 32 caracteres o más.
- **Cripto › Seguimiento.** Agrupa wallets propias o ajenas, también de redes
  distintas, con saldo conjunto, valor en euros y últimos movimientos. Las ajenas
  solo se siguen: ni se importan ni suman al total. El detalle trae historial con
  filtros y enlaces al explorador, **gráfico de flujo** de los movimientos, **visor
  de UTXO** en Bitcoin y **visor de tokens** en Ethereum y BNB.
- **Tokens: contratos verificados e imitaciones.** Cada token muestra su contrato y
  su estado. Los contratos de las listas públicas de Uniswap y CoinGecko salen
  verificados y los demás con ese símbolo en esa red, como imitación, salvo que
  decidas otra cosa; lo marcado como imitación no se importa. También se le puede
  poner un ticker de precio a un token sin activo.
- **Avisos de wallets por Telegram.** Por wallet o por seguimiento: movimientos
  nuevos, mínimos en moneda o euros, límites de saldo, wallet que despierta tras N
  días, actividad sospechosa (dirección que imita a otra conocida, wallet casi
  vaciada, polvo, ráfagas de envíos), agrupación y horas de silencio, con perfiles
  de un clic.
- **Libreta de direcciones.** Marca direcciones como propias o ajenas con un apodo.
  Un movimiento hacia una propia cuenta como **entre mis wallets** en el historial,
  los avisos y Transacciones.
- **Carteras conocidas.** Catálogo de wallets públicas incluido en la aplicación
  (exchanges, fondos y otras), que se busca y se sigue con pocos clics y que admite
  entradas propias, cifradas en `API/carteras.key`.
- **Monedas de Satoshi.** Saldo real a partir de una foto incluida de las monedas
  sin gastar y, si se activa, vigilancia de cada bloque nuevo (~210 MB al día) con
  aviso por Telegram si se gasta alguna.
- **Servicio `worker`.** Copias automáticas, snapshots, Telegram y avisos corren en
  un contenedor aparte con la misma imagen, para no ocupar los hilos de gunicorn. El
  vigilante lo controla por un fichero de latido (`latido:<fichero>` en
  `VIGILANTE_URL`). Sin Docker, la web sigue arrancando esas tareas
  (`[server] tareas_en_web`). Tope de memoria en `PORTFOLIO_WORKER_MEM_LIMIT`, 1 GB
  por defecto.
- **Ajustes › Avisos.** Página propia para elegir qué avisos llegan. Cada aviso de
  Telegram lleva una imagen de cabecera con su tipo y gravedad, y sale como texto si
  la imagen no se puede enviar.
- **Módulo de inicio.** Ajustes › Módulos elige, por portfolio, qué módulo se abre
  al arrancar (columna **Principal**).
- **Copias con wallets.** Con **Incluir las claves de API y las wallets en las
  copias**, viajan dentro del paquete cifrado. Una exportación manual solo las lleva
  si tiene contraseña.
- **Barra de progreso** en la esquina inferior derecha mientras se leen wallets.
- **Watchlist: lista Seguimiento**, con la moneda de cada red seguida y los tokens
  vistos, sin imitaciones.
- **Nueva configuración:** `ETHERSCAN_API_KEY`, `NODEREAL_API_KEY`, sección
  `[wallets]` de `config.ini`, `PROVEEDORES_TIMEOUT_CONEXION`,
  `PORTFOLIO_TAREAS_EN_WEB`, `PORTFOLIO_MEM_LIMIT`, `PORTFOLIO_WORKER_MEM_LIMIT` y
  `PORTFOLIO_PIDS_LIMIT`.

### Cambiado

- **Estado de las APIs no gasta cuota al abrirse.** Enseña cómo terminó la última
  petición real a cada proveedor; solo «Comprobar ahora» los sondea. Un límite deja
  de enseñarse si nadie vuelve a llamar al proveedor: a los 5 minutos si era por
  segundo y a las 24 horas si era la cuota.
- **Alpha Vantage sale del respaldo por defecto** (`[mercado] orden_respaldo`). Solo
  se le llama si un activo o token la tiene elegida, al buscar con su botón o con
  «Comprobar ahora». Un `MERCADO_ORDEN_RESPALDO` propio se respeta.
- **Telegram:** los interruptores de avisos pasan de Ajustes › Telegram a Ajustes ›
  Avisos, y los mensajes dejan los emojis por la cabecera de imagen.
- **Conexión a servidores con varias IP:** si una no contesta en 3 s se pasa a la
  siguiente, en vez de agotar el timeout entero.
- **Watchlist:** los filtros de origen enseñan una sola fuente cada vez.
- **Entradas de wallet por verificar.** Una entrada de dinero importada de una wallet
  no cuenta en la posición hasta verificarla. Las filas «recibida» importadas antes y
  las que pierden su verificación quedan en Transacciones como «Pendiente de
  verificar».
- **Detalle de una transacción.** Nuevo diseño: tipo e importe en cabecera, ruta
  origen → destino con el dueño de cada dirección y textos revisados.
- **Lecturas del detalle de un seguimiento.** Los movimientos, tokens y UTXOs leídos
  se guardan cifrados en `API/wallets_lecturas/`. Al volver a entrar se ven al momento
  con su fecha de carga mientras se buscan los nuevos, sin vaciar la tabla, y un fallo
  de la red no se los lleva. **Volver a leer** sustituye lo guardado. No entran en las
  copias de seguridad: se regeneran leyendo la red.

### Corregido

- **Comisión de un movimiento «entre wallets» con origen propio.** Decía que la pagó
  quien envió y, en Bitcoin, dejaba la fila sin comisión. Ahora consta como pagada por
  ti y se descuenta de la posición, también en Bitcoin. Las filas ya importadas se
  completan solas al abrir Transacciones. Si solo marcas la transacción y no su origen
  (retirada de un exchange), la comisión sigue sin aplicarse sola.
- **Posición de Activos y panel lateral.** No se actualizaban al marcar una
  transacción, sincronizar una wallet o completar una comisión, hasta el siguiente
  refresco periódico.
- **Alpha Vantage con la cuota agotada.** El aviso llega dentro de un 200 y no se
  reconocía como límite: el proveedor nunca entraba en reposo y cada activo gastaba
  otra petición. Ahora entra en reposo y Ajustes lo enseña como cuota agotada.
- **`docker-up.sh` y `docker-update.sh`** ya no se cortan si `docker compose up` da
  error porque la web tarda en estar sana: llegan al diagnóstico o a la vuelta atrás,
  y un fallo al volver atrás no se lleva las indicaciones finales.
- **Cotización de memecoins:** al buscar un activo, un precio como 0,00000493 ya no
  llega redondeado a 0,00.

### Seguridad

- Las wallets ajenas son direcciones públicas de otros y van sin cifrar en
  `API/wallets_ajenas.json`. Ese fichero, `API/satoshi_vigilancia.json` y los
  bloqueos quedan fuera de git, y todo `API/` queda fuera de la imagen Docker.
- Las wallets enlazadas se muestran enmascaradas: **Ver completas** pide la
  contraseña de acceso.

---

## [4.9.0] — 2026-10-27

**Esquema de base de datos:** sube al **26**. Al arrancar se añaden columnas
(la divisa de cada venta, `ventas.currency`, se rellena con la de su activo, y el
flujo de dinero de cada snapshot, `portfolio_snapshots.flujo`, vacío en los
puntos que ya existen, y el valor de mercado de cada conversión cripto,
`activo_conversion_rows.valor_eur`, vacío en las que ya existen);
para deshacer la actualización hay que volver a la imagen anterior y
restaurar la copia `pre-esquema-21-a-…` que se guarda al migrar.

**Puerto por defecto:** pasa del 5000 al **5050** (ver «Cambiado»).

### Añadido

- **Conversiones: cantidad de la contraparte.** Cada conversión guarda también
  cuánto se recibió o entregó de la otra cripto del par (`cantidad_contraparte`
  en `activo_conversion_rows`). Las conversiones que ya existían la tienen vacía
  y se ven igual que antes; el dato es informativo y no entra en ningún cálculo
  de posiciones.
- **Conversiones: comisión.** Cantidad y moneda de lo que cobró el exchange
  (`comision` y `comision_moneda`), opcional e informativa como la anterior.
- **Fundamentales: panel desplegable ampliado.** Rating parcial de medias y de
  osciladores; cada media coloreada según el precio esté por encima o por
  debajo; Ichimoku, VWMA, Hull MA y bandas de Bollinger; Estocástico RSI, CCI,
  Momentum, Awesome Oscillator, Williams %R y Ultimate Oscillator; pivotes
  clásicos, Fibonacci, Camarilla, Woodie y DeMark en mensual, semanal o anual;
  rendimiento a 1 semana, 1, 3 y 6 meses, en el año y a 1 año; máximo y mínimo
  de 52 semanas y máximo histórico con la distancia al precio, ATR,
  volatilidad, volumen relativo y beta; y, en acciones y ETF, márgenes, free
  cash flow, valor de empresa, EV/EBITDA, próximos resultados, patrimonio y
  gastos del fondo. Todo sale de la misma petición al scanner de TradingView.
- **Cuenta remunerada: gráficas y resumen del año.** Bajo la tabla, barras de
  neto e impuestos por mes y la línea del neto acumulado, con tooltip por mes.
  Junto a Total e Impuestos, una tarjeta con bruto, media mensual, mejor mes,
  retención, variación frente al año anterior (en los mismos meses) y una TAE
  aproximada: intereses brutos de los últimos 12 meses entre el saldo actual de
  la cuenta enlazada en Finanzas › Cuentas.

- **Ventas: permutas de cripto por cripto.** Una conversión entre criptos se
  trata como una permuta (DGT V0999-18 y siguientes): transmisión de lo
  entregado, valorada a mercado en ese momento y con su ganancia o pérdida por
  FIFO, más la adquisición de lo recibido por ese mismo valor. Entran en el
  cálculo del ejercicio y salen en el informe de la renta como «permutas»,
  aparte de las ventas a fiat. El valor de mercado solo se toma de la propia
  conversión (columna opcional `valor_eur`); sin él la permuta sale con
  incidencia y no se inventa nada. Las transferencias entre wallets propias no
  son hecho imponible: solo la comisión de red reduce existencias. Un activo
  recibido por conversión ya no da «stock insuficiente» al venderse.
- **Verificación en dos pasos por Telegram (opcional).** Con ella activada,
  usuario y contraseña ya no bastan: el servidor manda un código de un solo uso
  al chat de Telegram configurado y la sesión no se abre hasta escribirlo. Se
  activa en Ajustes › Cuenta y genera una frase de recuperación (deja entrar una
  vez y desactiva la 2FA). El código caduca, admite pocos intentos por envío,
  los fallos cuentan para el bloqueo por IP y hay un freno global por hora que
  avisa por Telegram. Los plazos se ajustan en `config.ini`
  (`CODIGO_2FA_MINUTOS`, `INTENTOS_CODIGO_2FA`, `REENVIO_2FA_SEGUNDOS`,
  `SEGUNDO_PASO_MINUTOS`, `FALLOS_2FA_POR_HORA`). Borrar `data/dos_factores.dat`
  desde el servidor es la salida de emergencia.
- **Alta de la cuenta desde la web.** La aplicación puede arrancar sin cuenta:
  `/setup` pide un código de un solo uso que se deja en
  `data/tmp/alta-inicial.txt` y en el log, para que nadie de la red se adelante.
  `docker-up.sh` lo muestra al final y ofrece crear la cuenta por terminal o por
  la web.
- **Métricas: ingresos, vencimientos y mercado privado.** Histórico de ingresos
  por origen (dividendos, cuentas, bonos, renta fija), vencimientos de renta
  fija y bonos, y gráficas de mercado privado (llamado, distribuido y valor
  actual).
- **Mercado privado: compras agrupadas por inversión**, con fila de totales
  desplegable que conserva lo abierto al editar.
- **Conversiones: valor de mercado.** Columna opcional `valor_eur`, con un botón
  que cuenta y filtra las conversiones que aún no la tienen, y selector de
  cripto con el color de Activos.
- **Rendimiento (TWR, XIRR, Dietz) con el flujo real de dinero.** Cada snapshot
  guarda cuánto dinero entró o salió desde el anterior (compras y cobros de
  ventas netos de comisión), en vez de deducirlo del cambio en lo invertido, que
  es un coste: antes la ganancia realizada desaparecía del rendimiento. Los
  tramos con operaciones sin convertir a euros quedan sin flujo y no se inventan.
- **Iconos como archivos** (`img/icons/`, Lucide, licencia ISC) en vez de SVG en
  línea, coloreados con el tema.
- **Herramienta `tools/detectar_snapshots_erroneos.py`.** Lista los snapshots del
  histórico mal valorados comparando el invertido guardado con el reconstruido.
  Solo informa; no borra nada.
- **Informes PDF.** `html2canvas` y `jsPDF` se descargan al exportar por primera
  vez y no en cada carga, y la exportación muestra progreso sin congelar la
  página.
- **Ajustes de caché en `config.ini`:** `DB_HEALTH_QUICK_CHECK_TTL`,
  `MERCADO_COTIZACION_TTL`, `PROVEEDORES_CAMBIO_VIGENCIA` y
  `PROVEEDORES_CAMBIO_OBSOLETO_MAX`.

### Cambiado

- **Puerto por defecto: 5050 en vez de 5000.** El 5000 lo usan otros programas
  en local (Steam, por ejemplo, manda `POST /` a `127.0.0.1:5000` cada 100 ms y
  llenaba el log de 401). Las instalaciones con Docker que ya tienen `PORT` en
  su `.env` —lo escribe `docker-up.sh` en el primer arranque— siguen en el
  puerto que tenían; solo cambia el valor de partida de las nuevas y de la
  ejecución sin Docker.

- **Invertido neto: comisiones de Operaciones también en acciones y ETF.** El
  invertido neto es siempre el importe sin comisiones, venga de la ficha o de
  una compra de Operaciones y sea cual sea el tipo de activo. Antes, en los no
  cripto, la comisión de las compras de Operaciones se quedaba dentro del neto.
  El cálculo fiscal no cambia: allí la comisión sigue sumando al coste de
  adquisición.

- **Rendimiento: cachés en servidor.** El histórico de snapshots ya convertido,
  su JSON y el resumen de rentabilidad se guardan por proceso y se invalidan
  cuando cambia la tabla (~2 ms frente a 40-50 ms por petición); las
  cotizaciones y los tipos de cambio actuales tienen caché con vigencia y
  respaldo si el proveedor falla; `/api/health` reutiliza el `quick_check`.
- **Fundamentales** pasa a ser un panel desplegable más amplio (ver «Añadido») y
  Mercado de privado, Métricas, Operaciones y Herramientas estrenan estilos.
- **Dependencias de desarrollo con hashes.** `requirements-dev.txt` se genera
  con `pip-compile --generate-hashes` desde `requirements-dev.in`; eslint 10,
  vitest 5, jsdom 29 y globals 17 en el frontend. Las acciones de GitHub van
  fijadas por SHA.

### Corregido

- **Valoración del histórico con datos ausentes.** Un activo sin precio se valora
  con el último conocido o a su coste, y un cambio caído usa el último de la
  caché; nunca 0 € ni un precio inventado. Todo fallback se registra y se marca.
- **Variaciones absurdas descartadas.** Un snapshot con otra escala o de una
  cartera a medio cargar ya no se muestra como movimiento de precio.
- **Snapshots:** un guardado con la cartera sin precios cargados (valor cero) o
  que se aleja del cálculo del servidor se rechaza con su motivo.
- **Guardar al ocultar la pestaña** solo ocurre si hubo cambios locales: una
  pestaña con la lista vieja ya no pisa lo guardado desde otro sitio
  (Operaciones y Stablecoins, con revisión y fusión).
- **Operaciones: filas intactas.** Las filas que vienen del servidor conservan su
  divisa y stablecoin en vez de recalcularse desde el par.
- **Ventas:** la comisión en cripto sale de las participaciones y el cálculo
  respeta la divisa de cada venta.
- **Colores ilegibles.** El color elegido para un activo se ajusta para leerse
  sobre el fondo del tema claro u oscuro, y los donuts con muchos activos
  pequeños ya no se ven como franjas oscuras.
- **Importar/exportar:** el ZIP se genera desde una copia consistente (API de
  backup de SQLite) y se comprueba su CRC; la importación valida los ajustes,
  rechaza filas que apuntan a algo inexistente y se revierte entera si una fila
  no cabe en vez de descartar en silencio con las tablas ya vaciadas.
- **Paneles:** las filas de KPI con clave ya no desplazan las `kpi:N` guardadas.
- **Fundamentales:** FCF y EV se convierten a la divisa de cotización cuando los
  estados financieros vienen en otra.

### Seguridad

- Instalación sin cuenta protegida por el código de un solo uso de `/setup`, y
  un `auth.dat` ilegible (SECRET_KEY cambiada) no cuenta como «sin credenciales».
- Las páginas de acceso llevan nonce de CSP y no se cachean.
- Cambiar o quitar el bot de Telegram con la 2FA activa avisa al chat anterior y
  no permite dejar la 2FA sin forma de recibir códigos.
- Trivy escanea en CI las imágenes de la aplicación y de Caddy (informativo), con
  versión y SHA-256 fijados.

---

## [4.8.2] — 2026-10-22

**Esquema de base de datos:** no lo toca (sigue en la **21**). Para deshacer la
actualización basta con volver a la imagen anterior.

### Corregido

- **Gastos e ingresos: el «···» de una fila abría o borraba otra.** La tabla del
  mes se pinta ordenada por fecha, pero cada fila llevaba su posición en ese
  orden y Editar y Eliminar la buscaban en los datos tal como están guardados.
  Con las filas guardadas en otro orden, Editar abría otro movimiento y Eliminar
  podía borrar uno distinto del pulsado. Ahora cada fila apunta a su propio
  movimiento.
- **Importes: el mismo criterio en el navegador y en el servidor.** Un punto sin
  coma es siempre el separador decimal: «0.001» BTC se veía como 1 BTC en
  pantalla y valía 0,001 en los cálculos del servidor. Con coma, la coma es el
  decimal y los puntos son de miles («1.234,56»); con los dos, el último es el
  decimal («1,234.56»). Lo tecleado se guarda en formato canónico, así que con
  el idioma en inglés ya no se leen cifras mil veces menores, y «12.000»
  acciones ya no cuentan como 12 en el FIFO.
- **Activos y ventas: un guardado desde otra pestaña ya no se pierde.** Como ya
  pasaba en gastos e ingresos, cada activo y cada ejercicio de ventas llevan
  una revisión. Si se guardaron desde otro sitio, el guardado se rechaza y los
  cambios de los dos lados se fusionan en vez de pisarse.
- **Cotizaciones: sin precios en la divisa equivocada.** Si se cambia la divisa
  o el ticker de un activo mientras se consulta su cotización, el precio que
  llega se descarta en vez de guardarse con la etiqueta nueva. El refresco
  tampoco pisa ya lo que se haya editado del activo entretanto.
- **Refrescar precios ya no agota el cupo de escrituras.** Con más de unos 100
  activos, el refresco al abrir dejaba la IP sin poder guardar nada durante un
  minuto.
- **Fiscalidad: la ventana de recompra se mide en meses.** La regla de
  antiaplicación de pérdidas cuenta dos meses (o un año) naturales, no 60 o 365
  días: desde el 31 de diciembre llega al 28 o 29 de febrero.
- **Redondeo de ventas.** Las ventas redondeaban los medios al par (0,125 → 0,12)
  y el resto de pantallas hacia arriba (0,13). Ahora todas redondean hacia arriba.
- **Participaciones con decimales en el resumen.** «0.5» participaciones se
  contaban como 5.
- **Importes desmesurados.** Un importe o un ajuste con más dígitos de los que
  caben se rechaza con un error claro en vez de provocar un fallo del servidor.
- **Abrir Gastos o Ingresos ya no escribe nada.** Sin ningún año guardado, el
  año actual se ofrece sin crearlo y se guarda con el primer cambio.
- **Snapshots.** Un `portfolios.json` ilegible ya no detiene los snapshots
  automáticos hasta reiniciar.
- **Actualizar desde Ajustes.** Un cerrojo que se queda huérfano (reinicio del
  host o proceso matado a mitad) ya no deja el botón sin efecto para siempre.

### Seguridad

- `docker-up.sh` exige a la primera contraseña el mismo largo mínimo que
  Ajustes, contado en caracteres y no en bytes.
- El actualizador y `docker-update.sh` crean sus temporales con `mktemp` y
  escriben el registro por un descriptor ya abierto. Así, desde el contenedor
  no se puede redirigir con un enlace simbólico una escritura del host.
- La etiqueta de tipo en las sugerencias de Seguimiento se escapa.
- `.gitignore` cubre también bases, credenciales y exportaciones fuera de
  `data/`.

## [4.8.1] — 2026-10-19

**Esquema de base de datos:** no lo toca (sigue en la **21**). Para deshacer la
actualización basta con volver a la imagen anterior.

### Corregido

- **Paneles: los controles de la cabecera, también en los ajustes.** En un widget
  estrecho la cabecera cortaba sus controles (el intervalo del análisis técnico,
  el periodo y el tamaño del mapa de mercado…) y los últimos no se podían pulsar.
  Ahora el ⚙ de cada widget los repite en una sección «Cabecera», la primera de
  la ventana, y los cambios se ven a la vez en los dos sitios.
- **Paneles: la barra de arriba ya no se va con el scroll.** Las pestañas y los
  botones (⚙, + Widget, Importar / Exportar, ↻, ✕) se quedan fijos; solo se
  desplazan los widgets. Arrastrar un widget hasta el borde sigue desplazando la
  rejilla.

## [4.8.0] — 2026-10-18

**Esquema de base de datos:** no lo toca (sigue en la **21**). Para deshacer la
actualización basta con volver a la imagen anterior.

La aplicación abre y responde más deprisa, sobre todo desde el móvil o una VPN.
Cada cambio está medido antes y después (`perf/report.md`): abrir la interfaz
pasa de ~8,5 s a ~3,1 s en la red local y de ~13,5 s a ~4,6 s con la latencia de
un acceso remoto. No hay nada que cambiar en el Atajo de iOS: sus rutas y
respuestas son las mismas.

### Cambiado

- **Cotizaciones al abrir, varias a la vez.** El refresco de precios de todos los
  activos se hacía uno detrás de otro: con 33 activos eran ~7 s con la interfaz
  cargando. Ahora van hasta 4 a la vez. Se piden las mismas cotizaciones al
  proveedor, solo que se solapan, y un fallo se sigue marcando con ⚠ en el
  lateral.
- **Una petición en vez de una por activo.** Vista general, Activos, Métricas,
  Paneles y Heatmap pedían la ficha de cada activo por separado (33 peticiones al
  entrar en cada una, ~170 al abrir la aplicación). Ahora las que se piden a la
  vez van juntas en una sola. Abrir la aplicación pasa de 342 peticiones a 182.
  No hay caché: lo que se lee después de guardar es siempre lo guardado.
- **El navegador guarda los JS y CSS propios.** Antes preguntaba por los 102
  ficheros en cada carga aunque no hubieran cambiado: en local apenas se notaba,
  pero desde el móvil eran más de 1 s antes de empezar a pintar. Ahora cada uno
  lleva en su dirección una marca sacada del propio fichero y se reutiliza
  mientras no cambie. Al actualizar, o al editar un fichero a mano, la marca
  cambia en menos de un segundo y el navegador baja el nuevo; no hace falta
  forzar la recarga. Con 40 ms de latencia, la página está lista en ~0,2 s en vez
  de ~1,3 s.
- **Evolución por tipo de activo en Métricas.** El gráfico con el rango completo
  tardaba ~0,5 s en cada cambio de rango o de modo, porque se recalculaba sobre
  todo el histórico. Ahora tarda ~0,06 s; el gráfico es exactamente el mismo.
- Los JS y CSS ya no se vuelven a comprimir en cada petición si no han cambiado:
  servirlos cuesta ~40 % menos.

### Añadido

- `GET /api/activos-lote?ids=a,b,c`: las fichas de varios activos de una vez,
  iguales a las de `/api/activos/<id>`. Es lo que usa la interfaz para lo
  anterior.
- Carpeta `perf/` con los scripts que miden todo lo de arriba (carga de la
  interfaz con Playwright, latencia por endpoint, prueba de carga HTTP, planes de
  consulta de SQLite, arranque y memoria, y un script de Docker para el
  servidor) sobre una copia aislada de los datos. La línea base, el diagnóstico y
  el informe con los números están en `perf/baseline.md`, `perf/diagnostico.md` y
  `perf/report.md`.

---

## [4.7.0] — 2026-10-16

**Esquema de base de datos:** no lo toca (sigue en la **21**). Para deshacer la
actualización basta con volver a la imagen anterior.

La interfaz se adapta a la pantalla: se ve bien en un monitor de 27" o 4K, en
cualquier iPad (también en horizontal) y en el móvil, no solo en el 24" para el
que estaba medida.

### Añadido

- **Escala automática en pantallas grandes.** En un 27" a 2560 o en un 4K sin
  escalado del sistema todo salía diminuto y con media pantalla vacía. Ahora la
  interfaz se amplía sola (×1,15 a ×1,75 según el tamaño) para que el ancho útil
  ronde el de un 24". Hace falta también alto: un ultrapanorámico (3440×1440) se
  queda en el escalón que le permite el suyo. Menús, tooltips, ventanas y
  gráficos siguen saliendo en su sitio y nítidos. En Safari se queda como antes.
- **Lateral como cajón en tablet y móvil.** Hasta 1180px de ancho, y en pantallas
  táctiles hasta 1400px (cualquier iPad, también el Pro en horizontal), el
  lateral de activos flota sobre el contenido en vez de comerse un tercio de la
  pantalla. Se abre con la pestaña de la derecha, se cierra tocando fuera y
  arranca cerrado. Abrirlo o cerrarlo ahí no se guarda: el ajuste es compartido
  y no debe abrir el lateral del ordenador. Antes, en el móvil, el lateral se
  escondía sin manera de abrirlo.
- **Tablas que caben en pantallas estrechas.** Cuando una tabla no cabe, sus
  cabeceras se parten en dos líneas («INVERSIÓN / BRUTA») y cada columna mide lo
  que ocupan sus cifras. La tabla de Vista general cabe entera en un iPad en
  horizontal. En escritorio no cambia nada.
- **Páginas ajustadas al alto visible.** En Vista general, Gastos, Ingresos y el
  Calendario del dinero, la página ya no crece con sus tablas: son ellas las que
  hacen scroll dentro y los botones («Añadir fila», el resumen lateral) quedan a
  la vista. Por debajo de un alto mínimo la página vuelve a desplazarse entera en
  vez de aplastar las tablas.
- **Ventana de actualización con progreso.** «Comprobar versiones» y
  «Actualizar» (en el desplegable de la versión y en Ajustes) abren una ventana
  con la versión instalada y la publicada, cuándo se comprobó y **qué trae**: las
  entradas de este changelog posteriores a la tuya, leídas de GitHub solo si hay
  versión nueva. Al confirmar, muestra la instalación paso a paso (recoger la
  petición, descargar, construir la imagen, reiniciar, comprobar que arranca) con
  barra de progreso y tiempos. Los pasos son los que anuncia `docker-update.sh`
  en `data/tmp/actualizacion.fase`; no es una animación de relleno. Se puede
  cerrar mientras instala, y el botón de la versión («Ver cómo va») la vuelve a
  abrir. Al acabar ofrece recargar la página; si falla, la barra se pone roja,
  muestra el detalle y ofrece reintentar. Sustituye al diálogo de confirmación.
  La primera actualización tras instalar esta versión todavía la hace el script
  anterior, que no anuncia fases: la ventana funciona, pero con menos detalle.

### Cambiado

- **Móvil:** márgenes más justos. Las pestañas de mes de Gastos, Ingresos, Ahorro
  y Dividendos, y los selectores de Métricas, desplazan en horizontal en vez de
  ensanchar la página. Las tarjetas de Métricas pasan a la línea siguiente cuando
  no caben, y las tablas anuales de Gastos e Ingresos guardan un ancho legible y
  desplazan.
- **Paneles:** los widgets de TradingView ya no muestran su propia barra de
  desplazamiento (la rueda sigue funcionando).

### Corregido

- La tabla de Vista general y la del top de Métricas eran más anchas que su caja
  y desplazaban en horizontal, también en un 24": las columnas Nombre (180px) y #
  (44px) tenían un ancho fijo en CSS que no contaba al repartir las columnas.
- Las tablas que no cabían se repartían sobre su propio ancho desbordado en vez de
  sobre el de su caja, y en un iPad se cortaban las últimas columnas
  (Rendimiento € y %).
- La versión al final de la barra de pestañas dejaba ver los botones a ambos
  lados del número al desplazar la barra.
- En el iPad, deslizar en diagonal una tabla la llevaba más allá de su borde con
  el rebote del sistema y dejaba un bloque vacío a un lado.

## [4.6.0] — 2026-10-15

**Esquema de base de datos:** no lo toca (sigue en la **21**). Para deshacer la
actualización basta con volver a la imagen anterior. Los paneles se guardan en las
preferencias de cada portfolio (`prefs_<id>.json`), que la versión anterior no
conoce: al volver atrás dejan de verse y se pierden en cuanto se guarde cualquier
ajuste. Si se piensa volver atrás, conviene exportarlos antes (Paneles › Importar /
Exportar › Exportar todos los paneles).

### Añadido

- **Activos › Paneles**: tableros a pantalla completa que se montan con widgets, como
  los paneles de Trade Republic. Se pueden tener varios, cada uno en su pestaña (doble
  clic para renombrar); uno nuevo empieza en una galería de plantillas (Research,
  Seguimiento, Cartera, Vacío) o con un solo widget. Salen con ✕ o Esc.
  - La rejilla es de 12 columnas: los widgets se reordenan por el asa de su cabecera,
    con la misma lógica que los bloques de Ajustes, y se estiran por la esquina.
  - **Tu cartera:** mapa de la cuenta, tabla de posiciones, rendimiento, distribución y
    resumen.
  - **Mercado:** mapa de mercado (los activos en bruto, sin tu dinero), gráfico de velas
    de TradingView con indicadores, favoritos, instrumento, análisis técnico, ficha y
    perfil de la empresa.
  - **Sentimiento:** miedo y codicia, amplitud, índices, mapa de sectores (S&P 500,
    Nasdaq 100, cripto) y escáner (más suben, más bajan, RSI, volumen inusual), con los
    mismos datos que la página de Sentimiento.
  - **Métricas:** cualquiera de los 30 gráficos y tablas de la página de Métricas.
  - **Información:** noticias (en inglés: TradingView no ofrece ese widget en español),
    calendario económico y notas.
  - Los widgets de un panel están enlazados: al pulsar un activo en uno, los gráficos y
    widgets de TradingView enlazados lo muestran.
  - Cada widget y cada panel tienen su ventana de ajustes (⚙): flotante, movible y con
    varias abiertas a la vez. Permite elegir activos o tickers, filtrar por tipo, cambiar
    columnas, periodos, intervalos, indicadores, agrupaciones y aspecto.
  - **Tickers sueltos:** en cualquier selector de activos se puede buscar en TradingView y
    añadir un símbolo que no esté en la cartera.
  - **Importar y exportar** paneles como fichero: el fichero no lleva importes ni ids de
    activos, sino símbolo y nombre, y quien lo importa los emparejas con los suyos.
  - Los paneles se guardan en el servidor, por portfolio.
- Las copias de seguridad y las importaciones de ZIP llevan los paneles y los devuelven al
  restaurar.

### Corregido

- La copia que se guarda antes de restaurar no incluía las preferencias de cada portfolio:
  restaurar una copia equivocada se llevaba por delante los paneles sin posibilidad de
  recuperarlos.
- Restaurar o importar justo después de cambiar algo en Paneles podía dejar los paneles
  antiguos: el guardado pendiente llegaba después y pisaba lo restaurado.

## [4.5.0] — 2026-10-14

**Esquema de base de datos:** no lo toca (sigue en la **21**). Para deshacer la
actualización basta con volver a la imagen anterior.

### Añadido

- Vista general: una lupa junto a los filtros para buscar un activo por nombre (Esc la cierra).
  Los filtros y las tarjetas de resumen van en una sola línea; si no caben, se desplazan de
  lado arrastrando.
- Las tarjetas «Mejor» y «Peor» muestran también el activo con más ganancia o pérdida en
  euros cuando no es el mismo que el del porcentaje.
- Logo y favicon propios en la aplicación, en el inicio de sesión y en la configuración inicial.

### Cambiado

- Los temas Claro y Oscuro tienen acento propio y ya no repiten el azul de Noche clara:
  verde azulado en Claro y violeta en Oscuro (botones, foco, pestañas, filtros activos,
  selección del panel lateral). El azul que identifica una categoría —Acciones, Banco,
  Mensualidades, el grupo Portfolio de Métricas— se mantiene en los tres temas.
- Oscuro: los grises del texto siguen una única escala, y los controles nativos (casillas,
  selector de fecha, barras de desplazamiento) se dibujan en oscuro.
- Las hojas de estilo están reorganizadas: cada tema en `css/themes/` (`noche-clara.css`,
  `claro.css`, `oscuro.css`), con su paleta arriba y sus reglas por zona; las piezas que no
  eran de ningún tema han salido a `css/components/`, `css/pages/` y `css/responsive.css`.
  Noche clara se ve exactamente igual.

### Corregido

- Claro y Oscuro: muchas piezas seguían en azul noche porque esos temas no redefinían los
  colores base: tarjetas Mejor/Peor/Beneficio realizado, lupa, menú ···, botones «Añadir»,
  selector de activo de Conversiones y Herramientas, controles y baldosas del Heatmap.
- Claro: verdes, rojos y naranjas que no se leían sobre blanco (tarjetas de Dividendos,
  Intereses, Earn, Staking, Cuentas y Ahorro; iconos de Ingresos; etiquetas de tipo de
  activo), la fila Mensualidades de Gastos casi invisible y la variación del activo
  seleccionado en el panel lateral.
- Oscuro: etiquetas en gris tan oscuro que apenas se veían (tarjetas de activos, Métricas,
  Bonos, Heatmap, Ajustes) y enlaces de Ajustes › Telegram en el azul del navegador.
- Trading journal, Ajustes y Ventas usaban variables de color que no existían; en Claro y
  Oscuro ahora toman las de la paleta (aparecen bordes que antes no se pintaban).

## [4.4.0] — 2026-10-13

**Esquema de base de datos:** sube a la **21**, desde la 20 (columna `wallet_desde` en
`transacciones`, vacía por defecto). Al migrar se guarda
`data/backups/auto/<portfolio>_pre-esquema-20-a-21_*.db`; para deshacer, levantar la
imagen anterior y restaurar ese fichero.

### Añadido

- «Ver movimientos en gráfico» en el menú ··· de Cuentas: una bolita por cuenta con lo que
  ha entrado y salido, y flechas entre ellas más gruesas cuanto más dinero ha pasado. Respeta
  el año y la cuenta seleccionados. Al pasar el ratón o pulsar una bolita se ven solo sus
  movimientos (entrantes en verde, salientes en rojo); también se puede ver como tabla.
- El mismo gráfico en Transacciones cripto (nuevo menú ···), para la moneda seleccionada y en
  sus unidades.
- Las transacciones cripto tienen un campo «Wallet origen», para que el gráfico sepa de qué
  wallet sale cada movimiento.

### Corregido

- Métricas ya no esconde un apartado que tiene selector de año o de mes solo porque el periodo
  elegido esté vacío: con él se iba el selector y no había forma de volver a otro periodo. La
  sección del saldo durante el mes tampoco desaparece antes de haber cargado sus datos.

## [4.3.1] — 2026-10-11

**Esquema de base de datos:** no lo toca (sigue en la **20**). Para deshacer la
actualización basta con volver a la imagen anterior.

### Corregido

- «Descargar informe (PDF)» descarga el PDF directamente en vez de abrir el diálogo de
  imprimir. Se genera en el navegador con `html2canvas-pro` y `jsPDF`, servidas desde
  `js/vendor/`, en hojas A4 numeradas que no parten filas ni dejan un título solo al pie.
- Los gráficos circulares de los informes ya no dejan huecos en blanco: van dos por fila solo
  si sus leyendas son cortas (y entonces miden lo mismo); si una es larga, cada gráfico ocupa
  su fila y la leyenda se reparte en columnas. Los porcentajes ya no se parten en dos líneas.

## [4.3.0] — 2026-10-11

**Esquema de base de datos:** no lo toca (sigue en la **20**). Para deshacer la
actualización basta con volver a la imagen anterior.

### Añadido

- Informe en PDF del portfolio («Descargar informe (PDF)» en el menú ··· de la vista
  general): resumen, distribución por tipo y por activo, posiciones, renta fija, dividendos,
  intereses de cuentas remuneradas y beneficio realizado por FIFO.
- Informe en PDF de finanzas del año seleccionado, desde los menús ··· de Gastos, Ingresos,
  Cuentas y Cuenta remunerada: ingresos, gastos, ahorro, mensualidades, saldo en cuentas,
  intereses, dividendos y transferencias, con su evolución mensual.
- Al pasar el ratón por cada % de la barra superior se ve el rendimiento en euros.

### Cambiado

- La vista general agrupa sus acciones en un menú ···: «Mostrar/Esconder ocultos», «Descargar
  CSV» y el informe en PDF.
- Los tooltips de toda la app usan el estilo de la app (y su tema claro/oscuro) en vez de la
  etiqueta nativa del navegador.

## [4.2.0] — 2026-10-10

**Esquema de base de datos:** sube a la **20**, desde la 19 (columna `cuentas_cobro` en
`ingresos_recurrentes`, vacía por defecto). Al migrar se guarda
`data/backups/auto/<portfolio>_pre-esquema-19-a-20_*.db`; para deshacer, levantar la
imagen anterior y restaurar ese fichero.

### Añadido

- Cada ingreso recurrente puede entrar un mes concreto en otra cuenta (selector bajo cada
  importe, como en las mensualidades).
- En Ingresos, las métricas de la derecha tienen scroll vertical propio y «Añadir fila»
  queda fijo abajo a la izquierda. «Añadir compra» en la ficha de un activo también.

### Cambiado

- «Evolución del saldo durante el mes» arranca en el saldo real con el que la cuenta entra
  en el mes (antes partía de los ingresos recurrentes) y se puede ver de todas las cuentas o de
  una sola; cuenta recurrentes y mensualidades con su cuenta y día, transferencias, comisiones,
  intereses y dividendos.
- La vista general escribe los nombres de columna completos («Precio medio», «Inversión
  bruta», «Rendimiento %»…) y los menús de navegación pasan a llamarse «Bolsa e Inversión»
  y «Mi dinero».

## [4.1.0] — 2026-10-09

**Esquema de base de datos:** sube a la **19**, desde la 17 (columna `cuenta` en
`mensualidades` e `ingresos_recurrentes`, y `cuentas_cobro` en `mensualidades`, todas vacías
por defecto). Al migrar se guarda
`data/backups/auto/<portfolio>_pre-esquema-17-a-19_*.db`; para deshacer, levantar la
imagen anterior y restaurar ese fichero.

### Añadido

- Cada mensualidad puede cobrarse de una cuenta concreta («Se cobra de» en el
  formulario). Su importe resta del saldo de esa cuenta en vez de la bancaria, y la
  tabla de mensualidades indica la cuenta cuando no es la bancaria. Las mensualidades
  existentes siguen saliendo de la cuenta bancaria.
- Una mensualidad puede cobrarse un mes concreto con otra cuenta (un selector bajo cada
  mes, como el día de cobro), y la tabla de mensualidades tiene una columna «Cuenta» con
  los anchos repartidos de forma más pareja.
- En la pestaña Mensualidades ya no sale la barra de meses, solo la de años.
- Los gastos de cada mes enseñan los cargos de las mensualidades en su día y con su cuenta,
  como filas informativas: no se guardan como gasto y no suman al total del mes.
- Igual con los ingresos recurrentes («Se cobra en»): suman al saldo de la cuenta
  elegida y, por defecto, a la bancaria.

### Cambiado

- En todas las tablas el espacio entre columna y columna es el mismo: cada columna mide
  lo que ocupa su contenido más ancho y lo que sobra se reparte a partes iguales entre
  ellas, con independencia de que el texto vaya a la izquierda o a la derecha. Si el
  contenido no cabe, la tabla se queda como estaba (los calendarios mantienen sus
  columnas iguales).

## [4.0.4] — 2026-10-08

**Esquema de base de datos:** no lo toca (sigue en la **17**). Para deshacer la
actualización basta con volver a la imagen anterior.

### Corregido

- El vigilante de actualizaciones dejaba de arrancar tras un `git pull`: el servicio de
  systemd ejecutaba `portfolio-actualizador.sh` directamente y necesitaba su bit de
  ejecución, que Git no guarda cuando el commit se hace desde Windows. Ahora el servicio
  lo lanza con `/bin/sh` y `instalar.sh` ya no cambia permisos de ficheros del
  repositorio, así que el servidor deja de verlos como «modificados» y el `git pull` de
  `docker-update.sh` no vuelve a abortar.

> **En el servidor, una sola vez tras actualizar:** `sudo sh tools/actualizador/instalar.sh`
> para que el servicio instalado use el `ExecStart` nuevo. Si el `git pull` se queja del
> permiso de `portfolio-actualizador.sh`, `git checkout -- tools/actualizador/portfolio-actualizador.sh`
> y repite.

---

## [4.0.3] — 2026-10-08

**Esquema de base de datos:** no lo toca (sigue en la **17**). Para deshacer la
actualización basta con volver a la imagen anterior.

### Corregido

- Ajustes seguía diciendo que **el vigilante del servidor no daba señales de vida** con
  el vigilante instalado y funcionando. La salida de `docker-update.sh` lleva colores
  ANSI, el carácter ESC se colaba en el campo `detalle` de `actualizacion.estado` y
  JSON no admite caracteres de control: la aplicación descartaba el fichero entero.
  Ahora el script limpia colores y caracteres de control, y escribe el estado en un
  temporal que renombra, para que la aplicación nunca lo lea a medias. Además, la
  aplicación lo lee con tolerancia (`strict=False`, y bytes inválidos sustituidos) para
  que un carácter suelto no vuelva a ocultar al vigilante.
- «Última publicada» enseñaba una versión antigua tras actualizar: la comprobación de
  GitHub se guarda 6 horas en `data/tmp`, que sobrevive a las actualizaciones. La caché
  recuerda con qué versión instalada se hizo y se descarta si esa cambia.

### Cambiado

- `.gitattributes`: los `*.sh` se guardan siempre con LF, también en Windows. Con CRLF
  el shebang hace que Linux no encuentre el intérprete.

### Añadido

- `tests/test_actualizador_script.py`: ejecuta el vigilante de verdad (en Linux) con
  salida con colores y comillas, y comprueba que el estado resultante es JSON estricto y
  lo lee la aplicación.

> **Si ya tienes el vigilante instalado**, tras actualizar no hay que reinstalarlo: el
> temporizador usa el script del repositorio. Si el aviso de Ajustes persiste con el
> `actualizacion.estado` antiguo, basta con borrarlo
> (`rm data/tmp/actualizacion.estado`): el vigilante lo recrea en menos de 30 s.

---

## [4.0.2] — 2026-10-08

**Esquema de base de datos:** no lo toca (sigue en la **17**). Para deshacer la
actualización basta con volver a la imagen anterior.

### Añadido

- `tools/actualizador/instalar.sh`: instala el vigilante de actualizaciones con un solo
  comando (`sudo sh tools/actualizador/instalar.sh`). Rellena usuario y ruta en el
  servicio de systemd, lo copia junto al temporizador y lo activa.

### Corregido

- El aviso «El vigilante del servidor no da señales de vida» de Ajustes no desaparecía
  aunque el vigilante estuviera instalado y sano: el script salía sin escribir nada si
  no había una actualización pedida, y el aviso solo se quita cuando existe
  `data/tmp/actualizacion.estado`. Ahora la primera pasada lo crea (estado `inactivo`)
  sin pisar uno que ya exista.
- `portfolio-actualizador.sh` e `instalar.sh` se guardan en el repositorio como
  ejecutables. Antes, el `chmod +x` de la instalación contaba como cambio local en el
  servidor y `./docker-update.sh` abortaba el `git pull` al actualizar. **Si ya lo
  instalaste, en el servidor ejecuta una vez
  `git checkout -- tools/actualizador/portfolio-actualizador.sh` antes de actualizar.**

---

## [4.0.1] — 2026-10-08

**Esquema de base de datos:** no lo toca (sigue en la **17**). Para deshacer la actualización basta con
volver a la imagen anterior.

### Añadido

- Telegram: `/backup` ahora **envía el ZIP al chat** además de crear la copia, con el
  nombre y el peso de pie. Responde a una orden tuya, así que no depende del aviso
  «Copias de seguridad» ni del silencio. Si el fichero no sale o pesa más de 50 MB,
  contesta solo con el texto y el motivo.

### Cambiado

- Ajustes › Proveedores: el diagnóstico ya no caduca a los 60 s. Se conserva hasta que
  una llamada real de un proveedor falla (clave, cuota, caída; un 400/404/422 no
  cuenta) y entonces se repite solo ese. Abrir o dejar abierta la pantalla no gasta
  cuota; «Actualizar» sigue repitiéndolo todo. La respuesta de la API deja de llevar
  `ttlSegundos`.
- Ajustes › Auto-backup: la nota aclara que el ZIP de las copias automáticas solo se
  envía si activas «Enviar el fichero de cada copia automática» en Ajustes › Telegram.

### Corregido

- Dos instancias en el mismo host (una de pruebas, otra copia) con distinta
  `SECRET_KEY` se echaban la sesión mutuamente porque las cookies no distinguen
  puertos. La cookie de sesión pasa a llamarse `pm_session_<puerto>`; **se cerrará la
  sesión una vez** al actualizar.
- Exportar: la descarga podía no empezar tras una exportación larga; el enlace se
  añade al DOM y la URL se revoca pasados 10 s.

---

## [4.0.0] — 2026-10-07

**Esquema de base de datos:** lo sube al **17** (desde la 12; tablas nuevas
`cuenta_remunerada_vinculo` y `revisiones_anuales`, y columnas `cuentas.dividendos`,
`cuentas.ahorro` y `dividendos.cuenta`; `cuentas.ahorro` se marca en las cuentas que
ya eran de tipo ahorro, y no se toca ninguna otra fila). Para deshacer la
actualización, levantar la imagen anterior y restaurar
`data/backups/auto/<portfolio>_pre-esquema-12-a-17_*.db`.

Correcciones de una auditoría de calidad y seguridad, y cuentas remuneradas
vinculadas a cualquier cuenta.

> **Hay que volver a descargar el Atajo de iOS** (Ajustes › API › Atajo de iOS).
> Ahora lleva dentro un token de acceso y el servidor lo exige; el atajo
> instalado responderá «Este Atajo no lleva el token de acceso» hasta que se
> sustituya. El fichero `.shortcut` pasa a ser un secreto.

### Añadido

- Ajustes › Auto-backup: **contraseña de las copias** para las claves de API. Sustituye a la
  de acceso a la web al cifrarlas en el ZIP (automático y manual). Se guarda cifrada
  con la `SECRET_KEY` en `data/backup_clave.dat` (junto a su clave derivada, PBKDF2
  600.000 iteraciones); «Ver guardada» la muestra 30 s tras pedir la contraseña de la web. Al restaurar en este servidor no se pregunta;
  en otro, o tras cambiarla, se pide la de entonces. Requiere `SECRET_KEY`.
- Cuentas › Nueva/Editar cuenta: desplegable **Cuenta remunerada** para
  vincular una de Finanzas › Cuenta Remunerada a la cuenta, sea del tipo que
  sea (banco, ahorro, exchange, broker, metálico). Una remunerada por cuenta y
  una cuenta por remunerada, garantizado por la base de datos; las que ya están
  en otra cuenta salen deshabilitadas. La tarjeta de la cuenta dice cuál lleva.
- Cuenta Remunerada y Cuenta de ahorro ya no crean cuentas propias: **se elige
  una cuenta que ya existe en Cuentas**. Una remunerada se llama como su
  cuenta (✎ la cambia por otra); las antiguas sin cuenta salen con ⚠ hasta que
  se les elija una. «Añadir cuenta de ahorro» marca una cuenta existente, de
  cualquier tipo, y «Quitar de cuentas de ahorro» la desmarca sin borrarla.
  Por eso el desplegable de remunerada desaparece de Cuentas › Editar y de
  Configurar cuenta, que ahora solo dicen si la cuenta lo es.
- Eliminar una cuenta en Cuentas pide escribir su nombre para confirmar.
- Cuentas › Nueva/Editar cuenta: casilla **Dividendos** para que una cuenta (de
  cualquier tipo, como mucho una) cobre los dividendos de los activos.
- El saldo de cada cuenta en Cuentas incluye ya los **intereses netos** de su
  remunerada y, en la que los cobra, los **dividendos** pasados a euros (hasta
  el mes actual). La tarjeta los desglosa. Antes solo los sumaba la ventana
  Cuenta de ahorro y las dos cifras de la misma cuenta no coincidían.
- Cuentas › Nueva/Editar cuenta: casilla **Cuenta remunerada**. Al marcarla se
  crea una remunerada con el nombre de la cuenta y se vincula a ella; al
  desmarcarla se desvincula y se conservan los intereses apuntados.
- Cuenta de ahorro: nueva pestaña **Gastos e ingresos**, con los gastos e
  ingresos pagados y cobrados en la cuenta. Movimientos queda solo para las
  transferencias entre cuentas y sus comisiones.

### Cambiado

- La ventana Cuenta de ahorro usa ese mismo vínculo (en ··· › Configurar
  cuenta es ahora un desplegable). Los vínculos que había en su configuración
  se pasan solos a la base al abrir Cuentas o Cuenta de ahorro; si una cuenta
  tenía varias remuneradas, se queda con la primera. Lo mismo con la casilla
  «Incluir los dividendos», que pasa a ser la de la cuenta.
- Cuenta de ahorro: la tabla se ajusta al contenido (sin altura mínima) y la
  columna del concepto tiene un ancho propio.

### Corregido

- Carteras con varios workers: al cambiar de cartera, el otro worker de
  gunicorn seguía leyendo y **escribiendo en la anterior**. Ahora cada proceso
  vuelve a leer `portfolios.json` cuando cambia y sigue a la cartera activa.
- «Importar ZIP» ya no sustituye la cartera activa por cualquier SQLite (una
  vacía incluida): comprueba que sea un portfolio íntegro, toma el mismo
  cerrojo que la restauración y guarda antes una copia del estado actual en
  `data/pre_restore/`. Si esa copia no se puede hacer, no se importa nada.
  «Importar JSON» también guarda la copia. Restaurar ya no sigue adelante sin
  copia previa.
- Las tres vías que abren ZIP subidos (importar, restaurar, importar cartera)
  rechazan los que se descomprimirían de forma desproporcionada antes de
  descomprimir nada, y extraen las bases de datos a disco en vez de a memoria.
  Un ZIP de 1 MB con 1 GB de ceros llevaba el proceso a 2 GB.
- Atajo de iOS: cada petición firmada vale una sola vez (antes se podía
  reenviar durante toda la ventana de tolerancia y cada envío creaba otro
  movimiento), y `X-Timestamp: inf` responde 401 en vez de 500.
- CI: `ruff`, `prettier --check` y `vitest` vuelven a pasar.
- Restaurar o reparar una base sustituye el fichero: ahora todos los workers
  reabren sus conexiones (antes el otro seguía escribiendo en el fichero
  anterior y esas escrituras se perdían al reiniciar).
- Un `ajustes.json` con valores de forma inesperada (importado, restaurado o
  editado a mano) ya no deja Ajustes en error 500: esos valores vuelven al de
  fábrica al leerlos.
- Ninguna ruta devuelve ya 500 por un cuerpo JSON que no es un objeto, ni por
  filas que no son objetos, ni por tipos raros en Ajustes o en el cambio de
  credenciales: es un 400 que dice qué pasa.
- Altas, importaciones, renombrados y borrados de carteras simultáneos ya no se
  pisan: id único y ningún `.db` borrado para reutilizar su nombre.
- Las claves de API se leen del mismo directorio en el que se guardan
  (`[rutas] claves`); la del Atajo, también.
- Escritura atómica de `auth.dat`; si no se puede leer, queda en el log.
- El log de migraciones dice de qué versión a qué versión va cada paso.
- Interfaz: las lecturas de la API se cortan a los 60 s, un 403 por token CSRF
  caducado se repite solo y un 429 dice cuánto esperar.

### Mantenimiento

- `js/cartera/assets.js` (6.400 líneas), `js/analisis/metricas.js` (6.000) y
  `js/ajustes/ajustes.js` (4.400) se han partido en ficheros de menos de 1.600
  líneas. En Ajustes, cada panel es ahora una función propia en lugar de un
  bloque dentro de una única función de 3.900 líneas. El código no cambia de
  comportamiento; una prueba comprueba que todo fichero de `js/` se carga desde
  `index.html`.
- Ninguna función de Python supera ya complejidad 30 (salvo la migración
  histórica del esquema 1): `save_settings`, la restauración de copias, la
  importación de ZIP, el guardado de stablecoins y la puntuación de símbolos de
  Finnhub se han partido. Los dos últimos se verificaron contra la versión
  anterior con miles de entradas aleatorias.
- Código duplicado unificado: copia consistente de SQLite (había 4 versiones),
  derivación de claves PBKDF2→Fernet (3), escrituras atómicas de JSON (3 más),
  `normalize_year` y el patrón de nombres de preferencias. La clave derivada de
  SECRET_KEY se cachea en vez de recalcularse en cada lectura de un secreto.
- Pruebas nuevas para `POST /api/stablecoins`, que no tenía ninguna.

### Seguridad

- Atajo de iOS: los endpoints sin sesión solo responden a IPs, a `localhost` y
  a los nombres de host por los que ya se ha entrado con sesión iniciada. Cierra
  el DNS rebinding desde una web visitada en la LAN. **Si el Atajo usa un nombre
  de host**, abre la web una vez con ese nombre e inicia sesión tras actualizar.
- Lo que escribe el usuario (nombres, notas, fechas, pares…) se escapa antes de
  pintarse en Operaciones, Conversiones, Stablecoins, Trading, Transacciones,
  Mercado privado, Bonos, Herramientas, Métricas, Ajustes y Carteras. La CSP ya
  impedía que se ejecutara, pero el HTML se colaba en la página.
- Cerrar sesión es un POST con token CSRF (antes un enlace o una imagen de otra
  web podía cerrarla) y el login rechaza formularios enviados desde otro origen.
- El tiempo de respuesta del login ya no delata si el usuario existe.
- Las sesiones cerradas dejan de valer durante toda la vida de la cookie (antes
  la revocación se olvidaba a los 30 días).
- La contraseña nueva debe tener al menos 10 caracteres; el usuario, como mucho 64.
- Ajustes › API ya no recibe las claves completas al abrirse: el valor de cada
  una se pide al pulsar el ojo.
- El tope de 5 MB por petición se aplica también a los cuerpos en chunked.
- El informe fiscal en CSV neutraliza las fórmulas (`=`, `+`, `-`, `@`) en los
  textos escritos por el usuario.
- Se acotan los costes de scrypt que se aceptan al abrir las claves de un ZIP.
- Docker: el contenedor principal arranca con `no-new-privileges` y la imagen ya
  no incluye `node_modules`, las pruebas ni la carpeta de auditoría.

Segunda ronda de la auditoría (7 de octubre):

- **Tipo de cambio histórico de las compras:** se borraba cada vez que se abría
  Cartera, Operaciones, Herramientas o Seguimiento (`GET /api/operaciones`
  reescribía todos los activos) y en cada guardado de un activo o del ejercicio
  de ventas. Ahora se conserva mientras no cambien la fecha ni la divisa de la
  operación. Los tipos ya perdidos se recuperan con «Rellenar tipos» en Ajustes.
- `GET /api/operaciones` ya no reescribe los activos: solo actualiza las
  operaciones completadas que hayan cambiado, en una transacción.
- **Gastos e ingresos que desaparecían:** guardar un año con la pestaña abierta
  desde antes borraba lo que hubiera entrado entretanto (por el Atajo, otra
  pestaña u otro dispositivo). Cada año lleva ahora una revisión: el guardado
  sobre una copia antigua se rechaza y la pestaña combina sus cambios con los
  del servidor antes de repetirlo, avisando.
- **Atajo de iOS:** cualquier equipo de la red local podía pedir una firma a
  `/api/preparar` y apuntar movimientos sin conocer la clave. Todas las rutas
  del Atajo exigen ahora el token de dispositivo que va dentro del `.shortcut`;
  regenerar la clave lo revoca. La cuenta del movimiento se busca en la cartera
  de destino, no en la activa.
- El servidor no arranca con la `SECRET_KEY` de `.env.example` ni con una de
  menos de 32 caracteres: con la de ejemplo se podía abrir sesión sin contraseña.
- Se escapa el texto de usuario en las pantallas que aún lo pintaban como HTML
  (intereses, transacciones, stablecoins, ficha del activo, seguimiento,
  métricas, mensajes de error de carteras y nombres del certificado).
- Herramientas: los botones «Ratio histórico» y «Ratio ref.» no hacían nada (la
  CSP bloqueaba sus `onclick`).
- La copia previa a una migración se hace de la base que se migra, no de la
  activa, y cada paso de migración es atómico.
- `/api/fx/rellenar` ya no bloquea las demás escrituras mientras descarga
  tipos de la red, y para a los 60 s dejando el resto para la siguiente pasada.
- Las peticiones sin sesión no gastan el cupo de escrituras de la IP.
- El token del bot de Telegram ya no viaja al navegador (solo su máscara).
- Telegram: enviar el fichero de cada copia automática es una opción aparte y
  viene **apagada**; el aviso de texto sigue saliendo.
- Los nombres del certificado HTTPS solo admiten IPs y nombres de host válidos.
- Los ZIP con ficheros de ajustes de más de 4 MB o con miles de entradas se rechazan.
- La limpieza de temporales de copias huérfanos vuelve a encontrarlos.
- La caché de variaciones históricas distingue de cartera y se invalida en
  todos los workers.
- Si `auth.dat` no se puede leer, se aparta como `auth.dat.ilegible-<fecha>`
  en vez de sobrescribirlo con las credenciales del `.env`.
- El bloqueo de login tras varios intentos se comparte entre workers.
- La cookie de sesión y la de CSRF llevan `Secure` según el estado actual del
  HTTPS en todos los workers.
- Restaurar una copia completa comprueba la integridad de cada base, y se
  restaura sobre el mismo fichero para que el otro worker vea el cambio al momento.
- No se pueden crear ni renombrar dos carteras con el mismo nombre.
- Varias rutas devolvían 500 con listas de elementos que no son objetos.
- Los errores de conexión con proveedores ya no muestran el texto del sistema
  operativo; el detalle queda en el log.
- Al borrar el último año de gastos, ingresos o ventas se crea el año en curso
  (antes, siempre 2026).
- Docker: rotación de logs, límites de memoria y procesos, y 30 s para que
  gunicorn termine lo que tenga en curso al parar.

## [3.2.3] — 2026-10-06

**Esquema de base de datos:** no lo toca (sigue en la **12**).

- Gastos e Ingresos: corregido un fallo al editar un movimiento. Al guardar, la
  fila se buscaba por su posición en la lista, que dejaba de valer si la tabla
  estaba ordenada: se sobrescribía otra fila (y el cambio, por ejemplo de
  cuenta, no se veía) o se añadía una copia. Ahora se localiza por su contenido.
  Además, pulsar varias veces «Guardar» ya no crea movimientos repetidos.
- Cuentas: las columnas Cantidad y Comisión mantienen ancho y alineación a la
  derecha aunque una transferencia no tenga comisión («—»).
- Métricas: el detalle de gastos por tipo muestra la cuenta de cada movimiento.

## [3.2.2] — 2026-10-06

**Esquema de base de datos:** no lo toca (sigue en la **12**).

- Ajustes: al arrastrar un panel para reordenarlo, el propio panel se coloca en
  vivo en el hueco donde va a caer (con borde discontinuo), como las tarjetas de
  Activos, en lugar de la línea azul de antes. Si se suelta fuera de una columna,
  el panel vuelve a su sitio.
- Cuentas: «Total en cuentas» y «Comisiones pagadas» comparten un mismo bloque
  arriba del lateral, uno a cada lado, y sin el texto explicativo (queda como
  ayuda al pasar el ratón). Cada cuenta sigue en su bloque independiente.

## [3.2.1] — 2026-10-06

**Esquema de base de datos:** lo sube a la **12** (desde la 11). Columna nueva
`comision` en `transferencias`, vacía por defecto: ninguna transferencia
existente cambia.

- Las transferencias entre cuentas pueden llevar **comisión**, que va por su
  lado y no se mezcla con el importe: con importe 149 y comisión 1,49, la cuenta
  de destino recibe 149 y las comisiones suman 1,49. La comisión se descuenta
  además del saldo de la cuenta de origen.
- Se refleja en Cuentas (columna nueva «Comisión», campo en el formulario y en el
  CSV, el total de comisiones pagadas y el detalle de cada cuenta, separado de
  entradas y salidas), en la lista de movimientos de la cuenta de ahorro (como un
  movimiento «Comisión · hacia …») y en la curva del saldo mensual de Métricas.

Para deshacer la actualización, levantar la imagen anterior y restaurar
`data/backups/auto/<portfolio>_pre-esquema-11-a-12_*.db`.

## [3.2.0] — 2026-10-06

**Esquema de base de datos:** no lo toca (sigue en la **11**).

- La copia de seguridad automática se envía al bot de Telegram como ZIP (si hay
  Telegram configurado y el aviso «Copias de seguridad» está activo). Si pesa más
  de 50 MB, o la subida falla, se manda solo el aviso de texto.
- Ajustes › Auto-backup: opción **Incluir las claves de API en las copias**. Van
  cifradas dentro del ZIP con el resumen de la contraseña de la web, de modo que
  al restaurar se pide esa contraseña (si no ha cambiado desde la copia, no).
  «Restaurar» y «Importar ZIP» devuelven las claves a `API/` cifradas con la
  `SECRET_KEY` de la instalación, o permiten restaurar sin ellas.
- Ajustes: las columnas de cada página se reparten por altura y no por número
  de bloques, para que no quede un hueco al pie de una de ellas. El orden que se
  hubiera guardado arrastrando bloques se descarta una vez (la clave de
  `localStorage` lleva ahora versión); los arrastres nuevos se respetan.
- Ajustes: «Actualizar la aplicación» pasa de Datos a Automatización, y Tipos de
  cambio se coloca junto a Moneda base en Portfolio. Las notas al pie de bloque
  llevan el mismo sangrado que los campos (clase `.ajustesNota`).

## [3.1.0] — 2026-10-05

**Esquema de base de datos:** lo sube a la **11** (desde la 9). Dos cambios:

- Columna nueva `coste_anual` en `activos`; se rellena con el último coste anual
  que tuviera alguna compra del activo y no se borra nada.
- Cuentas de dinero: tablas nuevas `cuentas` y `transferencias`, y columna
  `cuenta` en las filas de gastos e ingresos (vacía = cuenta bancaria, que es lo
  que eran todas). **Mueve datos:** los gastos con la categoría «Cuenta de
  ahorro» (aportaciones) y los ingresos con ella (retiradas) pasan a ser
  transferencias y **se quitan de Gastos e Ingresos**, porque eran dinero que
  cambiaba de sitio y no un gasto. Sin esas categorías no hay nada que mover.

Para deshacer la actualización, levantar la imagen anterior y restaurar
`data/backups/auto/<portfolio>_pre-esquema-9-a-11_*.db`.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Nada que editar a mano.

### Añadido

**Gastos › Cuentas.** Ventana nueva con las cuentas donde hay dinero: la cuenta
bancaria de Gastos e Ingresos (la de siempre, y la base de todo), las de ahorro,
los exchanges y los brokers. Se pueden añadir las que quieras, cada una con su
tipo y un saldo inicial opcional, y la ventana enseña el saldo de cada una y el
total.

- **Tipos de cuenta:** banco, ahorro, exchange, broker y metálico (el dinero en
  efectivo).
- **La cuenta bancaria se puede renombrar** (BBVA, Cuenta nómina…) y ponerle un
  saldo inicial; no se puede eliminar. Los nombres de siempre («Cuenta
  bancaria», «banco») siguen valiendo en la API del móvil.
- **Mover dinero entre cuentas es una transferencia, no un gasto.** Banco →
  exchange, banco → ahorro, ahorro → banco… viven en su propia tabla y no cuentan
  en Gastos, en Ingresos ni en la tasa de ahorro. Se pueden añadir, editar,
  eliminar, ordenar, filtrar por cuenta y descargar en CSV.
- **Pagar con otra cuenta.** El popup de Gastos lleva «Pagado con» y el de
  Ingresos «Cobrado en», con la cuenta bancaria por defecto (que es lo que eran
  todos los anteriores). Las tablas de movimientos de Gastos e Ingresos tienen una
  columna «Cuenta» —la segunda, tras la fecha— que en todos los anteriores pone la
  cuenta bancaria. Un gasto pagado con la cuenta de ahorro sigue siendo un gasto de
  su categoría, y cuenta en Gastos y en las métricas, pero baja el saldo de ese
  ahorro y no el del banco.
- **Cada mes de Gastos e Ingresos** tiene la tabla más compacta y, al lado, un
  anillo con el reparto del mes por tipo y otro por cuenta (en qué se gastó y con
  qué cuenta se pagó; qué tipo de ingreso fue y en qué cuenta entró más).
- **El saldo mensual de Métricas** (la cuenta bancaria) tiene en cuenta las
  transferencias y deja fuera lo pagado o cobrado con otras cuentas.

**Gastos › Cuenta de ahorro.** Ventana para las cuentas de tipo ahorro: cada una
es una cuenta de la ventana Cuentas y aquí se ve con más detalle.

- Movimientos de la cuenta: las transferencias que entran y salen de ella, los
  ingresos cobrados en ella y los gastos pagados con ella. Las transferencias se
  añaden, editan y eliminan desde aquí; los gastos y los ingresos, donde se
  apuntaron.
- Extracto anual de la cuenta bancaria (ingresos, gastos y balance; las
  transferencias no entran), saldo total y gráfica mensual con lo aportado y los
  rendimientos.
- Cuentas remuneradas y dividendos vinculables desde `···` › Configurar cuenta.
  Cada cuenta remunerada o los dividendos solo cuentan en una cuenta de ahorro.
- Objetivo de ahorro con barra de progreso y estimación de cuándo se alcanza.
- Aportación mensual automática: se crea sola al abrir la ventana, como
  transferencia desde la cuenta bancaria, desde el mes en que se activa. Lo que se
  borre no vuelve a crearse.
- Varias cuentas de ahorro (principal, Viaje, Coche…).
- Ordenar las tablas y descargar CSV.

**API del móvil (Atajo de iOS).** El movimiento acepta `cuenta` (con qué cuenta se
paga o en cuál se cobra). Las cuentas para elegir salen de `/api/cuentas-lista`
(nueva, por filtro de red local como `/api/portfolios-lista`, con `nombres` y la
bancaria la primera) y también de la clave `cuentas` de `/api/categorias`. El Atajo
que genera la app pregunta «¿En qué cuenta?»; los ya instalados siguen funcionando
y apuntan a la cuenta bancaria. El concepto del movimiento ya es opcional: puede
ir vacío y se apunta igual. La documentación del Atajo explica cómo añadirle la
elección de cuenta a uno ya instalado.

**Menú de Gastos.** Nuevo orden: Gastos, Ingresos, Calendario, Ahorro, Cuentas y
Cuenta de ahorro.

**Herramientas › Mercado › Divisas.** Comparador de divisas FIAT: eliges dos
(EUR y USD, por ejemplo), ves la cotización, su inversa, una conversión de
importes y la gráfica del par. El botón «Dar la vuelta» pasa de EUR/USD a
USD/EUR al instante, sin volver a pedir nada. Periodos de 1 día, 1 semana,
1, 3 y 6 meses, 1 y 5 años. El movimiento se ve en valor y en %: al pasar el
ratón (desde el inicio y frente al punto anterior), en las estadísticas del
periodo y en una tabla por día, semana, mes… que incluye lo que supone para la
cantidad que estés convirtiendo. Los datos salen de Yahoo Finance, sin clave.

### Cambiado

**Ahorro y Métricas.** Meter dinero en una cuenta de ahorro ya no cuenta como
gasto (ni sacarlo como ingreso): la tasa de ahorro, los gráficos de gastos e
ingresos y «Gastos (año)» / «Ingresos (año)» de la barra superior solo suman lo
que de verdad se ha gastado o ingresado.

**Herramientas › Capitalización objetivo.** Bitcoin y el oro están siempre
como referencias, sin buscarlos: la capitalización de Bitcoin se pide en vivo a
TradingView y la del oro se calcula como el oro extraído (~216.000 t, estimación
del World Gold Council de 2023) por el precio de la onza en vivo. Las demás
referencias las sigue añadiendo el usuario, y se muestran aparte, cada una en
su tarjeta; las que vienen de una búsqueda se actualizan al calcular, salvo las
que el usuario escribió a mano, y las que ahora son fijas se quitan de las
guardadas para no salir dos veces. El precio actual ya puede ser cero: entonces
el multiplicador y la subida salen como «—». Los datos del activo y las
referencias van en dos tarjetas, para que entre todo en pantalla.

**Gastos › tabla anual.** La primera columna es algo más ancha y la flecha de
«Mensualidades» queda en la misma línea que el nombre.

**ETFs › Coste anual.** Deja de ser una columna que se tecleaba en cada compra:
es del fondo, así que se pide una sola vez al crear el activo (solo si el tipo
es ETFs) y se puede cambiar desde «Editar activo». Se muestra en la cabecera de
la ficha junto al resto de datos del ETF.

---

## [3.0.3] — 2026-10-04

**Esquema de base de datos:** no lo toca (sigue en la **9**). Para deshacer la actualización basta
con volver a la imagen anterior.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Nada que editar a mano.

### Cambiado

**Métricas › Evolución del saldo durante el mes.** La línea del saldo pasa de
escalones a una curva suave (interpolación monótona, que no se sale de los
valores reales entre un día y otro).

---

## [3.0.2] — 2026-10-02

**Esquema de base de datos:** no lo toca (sigue en la **9**). Para deshacer la actualización basta
con volver a la imagen anterior.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Nada que editar a mano.

### Cambiado

**Métricas › Evolución del saldo durante el mes.** Los ingresos con fecha suben
el saldo en su día (antes entraban todos en el saldo inicial; ahora solo los
recurrentes). Cada mensualidad se resta el día en que se cobra (su día de
cobro del mes; el día 1 si no tiene). Al pasar el cursor por un día, el
tooltip lista sus movimientos.

**Crosshair en todos los gráficos de líneas.** Línea vertical en el punto activo
y horizontal a la altura del cursor, como ya tenía Evolución del Portfolio.
Barras y gráficos circulares quedan igual.

---

## [3.0.1] — 2026-10-02

**Esquema de base de datos:** no lo toca (sigue en la **9**). Para deshacer la actualización basta
con volver a la imagen anterior.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Nada que editar a mano.

### Añadido

**Pausar un proveedor desde Ajustes › API.** Cada fila de «Estado de las APIs»
(salvo «Tipo de cambio») tiene un botón **Pausar / Reanudar**. Un proveedor
pausado sale de la cadena de cotización y del sondeo de estado, así que no
gasta cuota, y conserva sus claves. Se guarda en `apisPausadas` de
`ajustes.json`. Solo afecta a cotizaciones y estado, no a la búsqueda de
símbolos ni a los históricos.

### Corregido

**Avisos de Telegram de Finnhub a pares («Fallo» / «vuelve a responder»).**
«No devolvió cotización» es el proveedor contestando bien sin conocer ese
ticker, no una caída; ya no dispara aviso de proveedor. Los avisos de fallo
reales indican ahora el activo («Al cotizar XXX: …»), y el error de Finnhub
nombra el ticker y las causas probables.

---

## [3.0.0] — 2026-10-01

**Esquema de base de datos:** lo sube a la **9** (tabla nueva `alertas_precio`,
sin tocar ninguna fila existente). Para deshacer la actualización, levantar la
imagen anterior y restaurar `data/backups/auto/<portfolio>_pre-esquema-8-a-9_*.db`.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Con Docker, el `docker-up.sh` levanta además el servicio nuevo
`vigilante` (ver más abajo). Nada que editar a mano.

### Añadido

**Alertas de precio en la ficha de cada activo.** Nueva pestaña «Alertas»:
«avísame cuando llegue a X» (precio igual o superior, precio igual o inferior,
o una variación del día de ±N %). Las comprueba el servidor cada
`[avisos] alertas_intervalo_minutos` (5 por defecto) aunque no haya ninguna
pestaña abierta, pidiendo la cotización solo de los activos que tienen alguna
alerta activa, y también al refrescar un precio a mano. Cada alerta salta una
sola vez y queda marcada con la hora y el precio que la disparó, hasta que se
reactiva: un precio que oscila alrededor del umbral no llena el chat. Con dos
workers de Gunicorn el aviso sale una sola vez: la base de datos decide quién
reclama la alerta.

**Muchos más avisos por Telegram.** Además de los problemas con los
proveedores de cotizaciones: copia de seguridad creada (manual o automática,
con tamaño y cuántas hay), copia fallida, copia restaurada o eliminada, base
de datos dañada al arrancar (reparada, restaurada o sin copia válida), login
bloqueado tras agotar los intentos, contraseña o usuario cambiados, servidor
iniciado, disco casi lleno (`[avisos] espacio_minimo_mb`), versión nueva
publicada y, si se activa, un resumen diario de cada cartera a la hora elegida
y un aviso en cada inicio de sesión. Ajustes › Telegram permite activar o
apagar cada tipo por separado.

**Comandos en el chat del bot.** `/status` (o `/estado`; base de datos, disco, última copia,
hilos de fondo), `/cartera`, `/activos`, `/precio btc`, `/alertas`,
`/backup`,
`/backups`, `/proveedores` y `/comandos`. El menú de
comandos se registra solo en Telegram. Solo contesta al chat guardado en
Ajustes; el resto se ignora sin responder, y un comando escrito hace más de
cinco minutos (mientras el servidor estaba parado) no se ejecuta.

**Aviso si la aplicación no responde.** Un proceso aparte, `python/vigilante.py`
(en Docker, el servicio `vigilante` de `docker-compose.yml`), pregunta a
`/api/health` cada 30 s y avisa por Telegram tras 3 comprobaciones fallidas
seguidas, distingue «no responde» de «responde pero degradado», recuerda cada
hora mientras siga mal y cuenta cuánto duró la caída cuando vuelve. Tiene que
ser otro proceso: una aplicación caída no puede avisar de que está caída. Si
Telegram tampoco es alcanzable en ese momento (una caída de internet), el aviso
se reintenta. Se configura en `[vigilante]` de `config.ini`.

### Cambiado

**Un solo oyente de Telegram por bot.** Con dos workers de Gunicorn, los dos
hilos hacían `getUpdates` a la vez: Telegram rechaza la segunda sesión (409) y,
ahora que hay comandos, cada uno habría contestado por su cuenta. El oyente
toma un bloqueo de fichero y el otro worker lo releva si el primero muere.

**La suite de tests ya no lee el `API/` real.** Un test que provocase un aviso
podía leer el `telegram.key` de quien ejecuta la suite y, con `SECRET_KEY`
exportada, mandar mensajes de verdad.

**Cabecera de la ficha de activo.** El precio actual pasa a ir bajo el nombre y
la primera tarjeta muestra ahora el valor actual de la posición. Las tarjetas
rellenan la altura de la cabecera, con el texto más grande y centrado, sin el
hueco en blanco que quedaba debajo.

---

## [2.9.1] — 2026-09-28

**Esquema de base de datos:** no lo toca (sigue en la **8**). Para deshacer la
actualización basta con volver a la imagen anterior.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Nada que editar a mano.

### Añadido

**Columna de posición en Fundamentales.** La tabla numera cada fila (#) para
poder referirse a una posición del ranking sin contar a mano.

### Cambiado

**La aplicación carga y navega más rápido.** El JS y el CSS propios, y los
fragmentos HTML de cada sección, se servían con `Cache-Control: no-store`:
cada carga —y cada cambio de pantalla— los volvía a descargar enteros aunque
no hubiera cambiado ni una línea. Ahora el navegador revalida contra el
fichero real (ETag) y solo repite la descarga cuando de verdad cambió algo.
Las respuestas propias también se comprimen con gzip cuando el navegador lo
acepta, y los `<script>` de la página cargan con `defer` para no bloquear el
primer pintado. El refresco del panel lateral de activos evita repintar la
lista entera cuando ningún precio se ha movido, y dejó de repetir sin querer
nueve peticiones (intereses, dividendos, bonos, gastos…) en cada arranque.

**El cálculo fiscal de Ventas ya no se rehace de cero en cada lectura.** El
reparto FIFO y la liquidación de todos los ejercicios se memorizan hasta que
cambia algo en la base de datos (ventas, fichas de activos u operaciones), en
vez de recalcular el histórico completo en cada visita a la pantalla.

**Arrancar sin un proxy delante (instalación sin Docker) ya no pierde
segundos al hacerlo.** La aplicación intentaba sincronizar el estado de HTTPS
con Caddy aunque no hubiera ningún proxy configurado, y se comía hasta 8 s de
reintentos contra una dirección que en ese despliegue no responde nunca.

### Corregido

**El filtro de tipo de Fundamentales no siempre respondía al primer toque.**
Un `<label>` con el checkbox dentro dispara el click del label y el que el
navegador reenvía al propio checkbox; los dos llegaban al mismo delegado y el
segundo deshacía lo que acababa de hacer el primero.

**El tooltip de los donuts (Planes de inversión, Sentimiento) quedaba tapado
por el texto central.** Un elemento posicionado pinta siempre encima de uno
estático aunque vaya antes en el DOM; el canvas necesitaba su propio
`position: relative` para quedar por encima.

---

## [2.9.0] — 2026-09-28

**Esquema de base de datos:** no lo toca (sigue en la **8**). Para deshacer la
actualización basta con volver a la imagen anterior.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Nada que editar a mano.

### Añadido

**Página nueva: Fundamentales.** Un screener de solo lectura sobre los
activos de tu cartera: capitalización, PER, P/VC, P/Ventas, BPA (con su
crecimiento interanual en el tooltip), rentabilidad por dividendo, ROE, ROA,
deuda/patrimonio, sector e industria, más una fila de técnico ampliable con
el rating de TradingView, RSI, MACD, medias móviles, ADX, estocástico y los
pivotes clásicos. Todo sale de TradingView por el mismo ticker que ya usa
cada activo para abrir su gráfico; uno sin ticker de TradingView resuelto se
enseña como tal, sin inventar ninguna cotización.

**Página nueva: Sentimiento.** El pulso del mercado en general, no de tu
cartera: el índice Fear & Greed de cripto —medidor y un histórico de doce
meses con lo de ayer, la semana y el mes pasados, y el máximo y mínimo del
año—, la amplitud de mercado en EE. UU. (cuántas acciones suben, bajan o
están planas hoy), los índices principales por región (EE. UU., Europa, Asia
y divisas, con clic para abrir su gráfico), un mosaico de «Distribución del
mercado» que se cambia entre S&P 500 —por sector, con el tamaño real del
patrimonio del ETF que lo sigue—, Nasdaq 100 y las mayores criptomonedas por
capitalización —con tooltip al pasar el cursor y clic para abrir el
gráfico—, las mayores subidas y bajadas del día, los extremos de RSI
(sobrecompra y sobreventa) y el volumen inusual. La pertenencia al Nasdaq 100
sale del propio dato de TradingView, no de una lista de cien tickers copiada
a mano que se desactualizaría en el próximo rebalanceo del índice.

---

## [2.8.1] — 2026-09-26

**Esquema de base de datos:** no lo toca (sigue en la **8**). Para deshacer la
actualización basta con volver a la imagen anterior.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Nada que editar a mano.

### Corregido

**La tarjeta «Precio actual» de la ficha del activo, reordenada y con más
espacio.** Se movió delante de «Cantidad», junto al resto de datos de la
posición, en vez de quedar suelta entre «Precio medio de compra» y «Capital
invertido». Las tarjetas del panel ahora reparten el ancho disponible en vez
de tener uno fijo, y la de ganancias/pérdidas —la única que a veces lleva el
desglose activo/divisa detrás— parte con más hueco para no verse apretada
cuando aparece.

---

## [2.8.0] — 2026-09-26

**Esquema de base de datos:** no lo toca (sigue en la **8**). Para deshacer la
actualización basta con volver a la imagen anterior.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Nada que editar a mano.

### Añadido

**«Precio actual» en la ficha del activo.** Junto a «Precio medio de compra»,
una tarjeta nueva enseña la última cotización tal cual la tiene la aplicación
—el mismo dato que ya usaba para calcular el valor de la posición—, para
poder comparar de un vistazo lo que costó y lo que vale ahora sin tener que
restarlo a mano.

### Cambiado

**Ajustes reorganizado.** «Tipos de cambio» pasa de API a Portfolio (va con
la moneda base y las divisas fiat) y «Cambiar contraseña» pasa de Seguridad a
Cuenta (junto a «Cambiar nombre de usuario»). El menú lateral agrupa ahora las
pestañas por tema con un separador, y Portfolio, API y Datos quedan
reordenadas para que ninguna de las dos columnas se quede mucho más larga que
la otra. Automatización gana un intervalo de «1 min» para el refresco de
precios y para el histórico de evolución del portfolio, y la sección de
«Tipos de cambio» explica que el dato del BCE cambia una vez por día hábil,
no cada vez que se comprueba.

**El mapa de calor abre el gráfico, no la ficha.** Pulsar una baldosa lleva
directo al gráfico de TradingView del activo, en el mismo modal flotante que
ya usan Seguimiento y Planes, en vez de navegar a su ficha completa: para
mirar un precio de un vistazo no hace falta salir del mapa.

### Corregido

**Un backup o un restore podían corromperse con dos workers de Gunicorn.**
El bloqueo que serializaba crear, restaurar y borrar copias vivía en memoria
de un solo proceso; con los dos workers que levanta Gunicorn, cada uno tenía
el suyo y no se enteraba del otro, así que dos peticiones a la vez —una a
cada worker— podían pisarse los mismos ficheros `.db` a medio escribir.
Ahora comparten el mismo bloqueo de fichero entre procesos que ya usaba la
copia automática del scheduler; si llega una petición mientras el bloqueo
está ocupado, espera unos segundos antes de responder que se reintente.

**Un restore interrumpido podía dejar la base de datos activa a medias.**
Restaurar escribía directamente sobre el `.db` en uso: si el proceso moría a
mitad de copia —timeout del worker, disco lleno, el fichero bloqueado por
otro proceso—, no quedaban ni los datos nuevos ni los antiguos, sino un
portfolio roto. Ahora la copia va primero a un temporal en el mismo disco y
solo sustituye al activo con un movimiento atómico si termina bien.

---

## [2.7.0] — 2026-09-26

**Esquema de base de datos:** no lo toca (sigue en la **8**). Para deshacer la
actualización basta con volver a la imagen anterior.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Nada que editar a mano. Los dos ajustes nuevos de `config.ini`
(`orden_respaldo` y `reposo_limite_segundos`) traen por defecto los valores que
estaban fijados antes, así que no cambia nada hasta que los toques.

### Añadido

**Tipos de cambio en Ajustes › API.** Una sección nueva enseña los tipos que usa
la aplicación para convertir: de la divisa de referencia que elijas (parte de tu
moneda base) a las demás, con la fuente, la fecha del dato, lo que tardó en
contestar y la hora de la comprobación. «Comprobar ahora» dice si el servicio
responde, y un interruptor lo vuelve a pedir cada minuto mientras Ajustes esté
abierto. El dato es la referencia diaria del BCE (vía Frankfurter): cambia una
vez por día hábil, no de minuto a minuto.

**El bot de Telegram contesta a `/start`.** Un hilo en segundo plano escucha los
mensajes que le lleguen al bot: cuando el chat guardado en Ajustes le manda
`/start` -paso obligatorio, porque Telegram no deja que un bot escriba primero a
nadie- responde confirmando la conexión; si le escribe cualquier otro chat -el
nombre de usuario del bot es público- lo ignora sin contestar nada, para no
confirmarle a un desconocido que hay un bot de verdad al otro lado.

**Columna «#» en Activos y Seguimiento.** Numera cada fila con su posición en
la lista, en el orden en que la tienes.

### Cambiado

**El respaldo entre proveedores se configura.** Qué proveedores se prueban, y
en qué orden, cuando falla el del activo (`[mercado] orden_respaldo` en
`config.ini`), y cuánto se deja de pedir a uno tras un límite de peticiones
(`reposo_limite_segundos`, 5 minutos por defecto). Estaban fijados en el código.

**Las divisas del interruptor «Convertir la cotización» salen del servicio de
cambio.** El selector ya no lleva una lista escrita en la página: ofrece las
divisas que admite un activo y que el servicio de tipos de cambio publica en ese
momento, con su nombre, y parte de la que ya tiene el activo. El tipo de cambio
en sí tampoco tenía por qué ceñirse a una lista: se le pide al servicio y, si no
conoce una divisa, es él quien lo dice.

**«Enviar prueba» de Telegram, más útil.** Guarda lo que haya escrito en los
campos si hace falta antes de probar, y si Telegram rechaza el mensaje porque el
bot no puede escribir primero, lo dice con el paso que falta en vez de devolver
el error en inglés tal cual.

**La cabecera de la ficha del activo se actualiza al editar.** Cantidad, precio
medio, capital invertido y ganancia se recalculan al añadir, editar o borrar una
compra, sin tener que salir y volver a entrar en la ficha.

**Tablas un poco más altas** en Activos y Métricas, y ajuste de alto en las de
Gastos e Ingresos.

### Corregido

**`OANDA:XAUEUR` y otros cruces de divisa salían «sin cotización».** El
buscador gratuito de TradingView no tiene esos cruces aunque se vean en su web.
Ahora se calculan como lo hacen los propios brókers: el par en dólares del mismo
mercado entre su tipo de cambio (`OANDA:XAUUSD / OANDA:EURUSD` da 3.761,68 €, lo
mismo que marca el gráfico de `OANDA:XAUEUR`). No hay ninguna lista de activos,
mercados ni divisas: todo sale del ticker elegido y de lo que devuelve la API, y
el sentido del tipo de cambio (EURUSD, pero USDJPY) se toma del par que exista.
Si al mercado le falta alguna pieza, el cruce sigue sin cotización: es el caso
de la plata, que no está en dólares en el buscador gratuito de ningún bróker.
Solo se calcula cuando falta la cotización directa, y el estado del activo dice
de dónde sale («Cotización calculada (OANDA:XAUUSD / OANDA:EURUSD)»).

**Buscar «XAG» en TradingView devolvía primero contratos de cripto.** Los
perpetuos (`BINANCE:XAGUSDT.P`, `OKX:XAGUSDT.P`…) son derivados de exchanges de
cripto, no plata. La búsqueda ahora ordena primero lo que la API marca como del
tipo de activo que has elegido (acciones, ETF, cripto o materias primas) y
dentro de eso por parecido con lo que has escrito; sin tipo elegido, manda el
orden de TradingView. Salen fuera las listas de palabras y marcas que decidían
el orden por el nombre del activo («gold», «silver», «ishares»…) y los puntos
extra a mercados concretos del buscador de Finnhub (`OANDA:XAU_`, `BINANCE:`,
`COINBASE:`). La búsqueda desde «Editar activo» se hacía además sin tipo de
activo, así que esa preferencia no se aplicaba nunca al editar.

**Cambiar el ticker a uno en otra divisa descuadraba el activo.** Desde la
2.5.0, con la conversión de divisa apagada, refrescar un activo en euros con un
ticker en dólares (`OANDA:XAUUSD`, `GC=F`) pasaba el activo entero a dólares.
Pero la divisa del activo es también la de lo invertido, y el rendimiento resta
uno de otro sin convertir: las compras hechas en euros pasaban a leerse como
dólares. La cotización vuelve a guardarse siempre en la divisa del activo,
venga el ticker en la que venga, y si el tipo de cambio no responde se mantiene
el último precio en vez de guardar dólares con la etiqueta de euros.

**El interruptor «Convertir la cotización de divisa» ahora fija la divisa del
activo entero.** Elegir una divisa distinta de la que tiene el activo convierte
precio y compras a la vez, igual que la opción «Moneda del activo» del menú de
la ficha; cambiarla desde ese menú mueve también el interruptor. Antes podían
quedar el precio en una divisa y las compras en otra.

**La conversión de divisa se apagaba sola.** El guardado automático de la ficha
del activo —al editar una compra o al pulsar «Actualizar cotización»— reenvía
el activo sin ese dato, y el servidor lo tomaba como «apagado». Ahora conserva
lo guardado cuando el campo no viene. Lo mismo pasaba con los activos ocultos,
que volvían a aparecer tras editar una fila de su ficha.

**Tras cambiar el ticker, el precio seguía siendo el del anterior** hasta el
siguiente refresco, a veces de otro proveedor y en otra divisa. Al confirmar un
ticker nuevo se pide la cotización al momento, y la lista de Activos recalcula
valor y rendimiento con ella.

---

## [2.6.0] — 2026-09-26

**Esquema de base de datos:** no lo toca (sigue en la **8**). Para deshacer la
actualización basta con volver a la imagen anterior.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Nada que editar a mano.

### Añadido

**Avisos por Telegram cuando falla un proveedor de cotizaciones.** Nueva
sección en Ajustes › Conexiones para dar el token del bot y el ID de chat: se
guardan cifrados igual que las claves de API, no en `ajustes.json`. Cuando un
proveedor se queda sin cuota, deja de responder o falla al pedir una
cotización real, llega un aviso a Telegram con el motivo; si después vuelve a
responder, llega un segundo aviso diciéndolo. Un mismo aviso no se repite
antes de 30 minutos, para que un refresco de cartera que reintenta el mismo
proveedor en cada activo no acabe mandando un mensaje por activo. Un botón
«Enviar prueba» comprueba la conexión sin esperar a que falle nada.

---

## [2.5.0] — 2026-09-25

**Esquema de base de datos:** lo sube a la **8** (columna `convert_currency`
en `activos`, vacía por defecto y sin tocar ninguna fila existente). Para
deshacer la actualización, levantar la imagen anterior y restaurar
`data/backups/auto/<portfolio>_pre-esquema-7-a-8_*.db`.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Nada que editar a mano.

### Añadido

**TradingView como quinto proveedor de cotizaciones.** Se puede buscar y
enlazar un ticker de TradingView (`NASDAQ:AAPL`, `BINANCE:BTCUSDT`,
`XETR:SAP`...) igual que ya se hacía con Finnhub, EODHD, Yahoo Finance o
Alpha Vantage: un botón **Buscar TradingView** más en el alta y la edición de
activos, que sale el primero si el activo todavía no tiene proveedor elegido,
o el que ya tenga guardado si se está editando uno existente. No necesita API
key ni cuenta. Buscar o pegar un ticker con mercado (`BITVAVO:BTCEUR`) filtra
por ese mercado en vez de tratar los dos puntos como texto suelto, así que
encuentra el activo correcto y no uno de otro mercado con el mismo símbolo.
El **gráfico embebido de la ficha** (el iframe de TradingView, también el del
diálogo «Gráfico» del panel lateral) usa ese mismo ticker de mercado cuando el
activo no tiene un «Ticker TradingView» propio puesto a mano: antes, un activo
dado de alta con este proveedor nuevo se quedaba sin esa rama y el iframe
cargaba el símbolo del activo en vez de un ticker real de TradingView, así que
el gráfico salía en blanco o con el instrumento equivocado. No todos los
listados tienen cotización disponible por esta vía -algunos brokers de CFD y
bolsas regionales pequeñas (comprobado con GETTEX y con pares en EUR de
algunos brokers de materias primas vía OANDA) no están en el buscador
gratuito de TradingView aunque el instrumento cotice y se vea bien en su
propia web-, así que entre varios listados del mismo activo se antepone el
que sí tiene precio, aunque el buscador de TradingView lo devolviera en peor
posición; si aun así ninguno lo tiene, el aviso lo dice explícitamente en vez
de guardarlo sin más. Ajustes › Datos ya incluye TradingView en el diagnóstico de
proveedores.

**Convertir la cotización a otra divisa, en tiempo real.** Un interruptor
nuevo en «Editar activo», junto al ticker: apagado (la opción por defecto) la
cotización se guarda tal cual la da el proveedor, como siempre. Encendido, se
elige una divisa (EUR, USD, GBP, CHF o JPY) y cada cotización que llega se
convierte a esa divisa con el tipo de cambio del momento antes de guardarse
-mismo mecanismo que ya usaba en solitario el botón «Actualizar cotización»,
ahora explícito y disponible también para el resto de refrescos. Sirve, por
ejemplo, para activos que un proveedor solo cotiza en dólares (los futuros de
oro y plata de Yahoo Finance, `GC=F`/`SI=F`) y se quieren ver en euros sin
depender de un proveedor con cuota mucho más corta.

**Mapas: periodo «Todo» en el mapa de la cuenta.** Junto a Día, Semana, Mes,
Año e YTD, un botón **Todo** que pinta cada posición con su rendimiento desde
que se compró hasta hoy: valor actual contra invertido, los mismos números que
el P/L de la ficha. La baldosa lleva el % y los euros ganados o perdidos, el
resumen de arriba suma el total de lo filtrado y la escala de color llega al
±50 %. Solo aparece en **Cuenta**: en **Activos** no hay una fecha de compra
común, y si estaba elegido al cambiar, el mapa vuelve a **Día**.

### Cambiado

**Cotizaciones: caché y respaldo entre proveedores.** Antes de pedir una
cotización se mira primero si hay un dato reciente en memoria (30 segundos por
defecto, ajustable en `config.ini` › `[mercado] cotizacion_ttl_segundos`): si
dashboard, cartera y gráfico piden el mismo activo casi a la vez, solo la
primera petición llega de verdad al proveedor. Si el proveedor elegido falla
por algo temporal (caída, límite de peticiones) y el ticker no está atado a la
sintaxis de un proveedor concreto, se prueba automáticamente con los demás en
vez de devolver el error directamente; un proveedor que acaba de dar un 429 se
evita 5 minutos antes de volver a intentarlo, para no perder cuota gratuita en
peticiones que ya se sabe que van a fallar. El botón **Actualizar cotización**
de la ficha de un activo pide siempre un dato fresco, sin pasar por esa caché.

**Planes: el reparto por activo pasa a ser una dona.** Una porción por activo
con lo que tiene planificado, el total del plan en el centro y una leyenda con
el % del plan y el importe de cada uno, en el mismo orden que la tabla. Cada
activo sale con su color propio si lo tiene, y si no con la paleta de
Métricas. Lo realizado de cada activo está en el tooltip de su porción y en el
de su fila de la leyenda.

### Corregido

**La columna «Provider» de Activos no se actualizaba al cambiar de
proveedor.** Editar un activo desde la lista guardaba bien el proveedor nuevo
en el servidor, pero la copia en memoria que pinta esa lista solo se refrescaba
con el nombre, el color y el ticker: el proveedor se quedaba con el valor
viejo hasta recargar la página entera.

**Precio medio de las operaciones spot completadas, otra vez en el precio de
ejecución.** La 2.2.0 pasó a valorar el lote con el «Total» de la operación
dando por hecho que va sin la comisión en €, pero ese campo se teclea a mano y
muchas veces la lleva dentro: una compra a 65.000 € con 0,45 € de comisión y
Total 299,70 € sumaba la comisión dos veces y el precio medio salía en
65.097,69 €. Vuelve el criterio de la 2.1.4: precio de orden × cantidad más la
comisión en €. El Total solo se usa si la operación no tiene precio.

**Herramientas: la tarjeta de parámetros y la de resultados no medían igual.**
Con la vista todavía sin calcular, la tarjeta de la izquierda —cuatro o cinco
campos— solía ser más alta que el aviso de la derecha, así que las dos
terminaban en alturas distintas y quedaba un hueco vacío junto a la más corta.
Ahora ambas ocupan el alto de la fila.

## [2.4.0] — 2026-09-24

**Esquema de base de datos:** no lo toca (sigue en la versión **7**). Para
deshacer la actualización basta con volver a la imagen anterior.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Nada que editar a mano.

### Añadido

**Herramientas, ordenada por lo que contesta cada una.** Las calculadoras se
agrupan en cinco categorías —**Proyección**, **Rendimiento**, **Cartera**,
**Fiscal** y **Mercado**— en vez de en una fila única de ocho botones donde
había que acordarse de cuál era cuál.

**Rebalanceo** (Cartera). Agrupa la cartera por tipo de activo, la compara con
el reparto objetivo que le pongas y dice qué mover para volver a él. Si indicas
una aportación, el ajuste se hace **solo comprando** siempre que dé de sí:
vender tiene peaje fiscal y comisiones, así que no se propone si se puede
evitar. Cuando no hay más remedio que vender, lo dice y remite a «Simular
venta».

**Simular venta** (Fiscal). Qué pagarías si vendieras hoy: coste FIFO, qué
lotes se consumen, si entra la regla de los dos meses y la cuota. No guarda
nada. La aritmética no se repite —`GET /api/herramientas/simular-venta` llama a
`stores/ventas_fifo.simular_venta()`, el mismo motor que liquida la tabla de
ventas—, así que la simulación no puede desviarse de lo que sale al vender de
verdad. La cuota es **incremental**: liquida el ejercicio con la venta y sin
ella, y resta. Aplicar un tipo fijo a la ganancia daría otro número, porque la
escala es progresiva y el saldo puede compensarse con pérdidas de ejercicios
anteriores.

**Precio medio, con tus compras de verdad.** Eliges el activo y trae sus
compras ya guardadas —las de la ficha y las de operaciones cripto, que un
activo puede tener de las dos— en lugar de teclearlas a mano.

**Tus propias herramientas.** Cada fichero `.html` que dejes en
`html/analisis/herramientas-extra/` es una calculadora más: sale en la
categoría **Propias** con el mismo aspecto que las de serie. El servidor las
descubre solo (`GET /api/herramientas-extra`) leyendo una cabecera de metadatos
al principio del fichero; si hay un `.js` con el mismo nombre, se carga con
ella. No hay nada que registrar ni ningún fichero de la aplicación que tocar,
así que sobreviven a las actualizaciones. Guía en
[docs/herramientas-extra.md](docs/herramientas-extra.md), con un ejemplo
completo ya en la carpeta (la regla del 4).

**Tres gráficos en la pestaña «Todos» de la ficha del activo.** En el hueco de
la derecha, lo que la tabla tiene pero no enseña de un vistazo:

- **Participaciones por origen** — cuánto de lo que hay en cartera viene de
  compras spot, de operaciones spot y de transacciones.
- **Ventas y ganancias realizadas** — en qué se reparte el dinero de lo ya
  vendido: lo que costó comprarlo, los impuestos y lo que queda limpio. Si el
  conjunto de ventas sale en pérdidas enseña el otro reparto, cuánto se
  recuperó y cuánto se quedó por el camino.
- **Capital invertido por año** — cuánto entró en el activo cada año, en una
  rampa de azules del más antiguo al más reciente. Las compras anotadas en otra
  moneda pasan por el cambio antes de sumarse.

Cada tarjeta dice el total debajo y, cuando no hay nada que repartir —un activo
sin ventas, por ejemplo—, lo explica en una frase en vez de dibujar un círculo
vacío. Se pliegan pulsando su título y lo plegado se recuerda entre repintados,
cambios de activo y recargas. Por debajo de 1180 px de ancho se colocan debajo
del recuadro en vez de estrecharlo.

**Resumen y leyenda en el mapa de calor.** Arriba a la derecha: cuántos activos
se están viendo, cuánto valen y cuánto se mueven en euros —respetando los
filtros, así que con solo «Cripto» marcado el resumen es el de la cripto— y la
escala de color con sus topes. Pulsar una baldosa abre la ficha del activo,
como pulsar su fila en Vista general.

### Cambiado

**Qué hace pulsar un activo de la barra lateral: ahora se elige.** Arriba de la
barra, un conmutador **Activo / Gráfico** con la misma forma que el de
Portfolio/Watchlist que tiene debajo. En **Activo** —lo de siempre y lo que
viene puesto— pulsar un activo abre su ficha. En **Gráfico** abre su gráfico de
TradingView en el diálogo centrado, sin moverse de la página en la que se
estaba; el panel lateral se actualiza igual con el activo elegido. Lo elegido
se recuerda, y un activo sin ticker de mercado lo dice en vez de abrir un
gráfico vacío.

**La tabla «Todos» de la ficha del activo, más fácil de leer.** Se queda con
las siete columnas que se miran —Origen, Fecha, Tipo, Participaciones, Precio,
Importe y Comisiones— y deja fuera «Comisiones cripto» y «Estado», que solo
salían en algunos activos y descuadraban el ancho de todo lo demás. Las
columnas pasan a tener un ancho fijo y el contenido va centrado, encabezado y
valor en la misma vertical, con los números en cifras de ancho fijo para que
los decimales caigan alineados.

Para cuadrarla hay una rejilla de ajuste: `todosGrid()` en la consola dibuja en
blanco el borde de cada celda y `todosGrid(false)` lo quita. No cambia ninguna
medida, así que la tabla se ve igual con la rejilla puesta que sin ella.

**«Compras spot» también dice cuántas filas tiene.** Era la única pestaña de la
ficha sin el número entre paréntesis. Se actualiza al añadir y al borrar, y las
filas recién añadidas, que están en blanco hasta que se rellenan, no cuentan.

**La barra de Activos, más corta.** Fuera el botón **Actualizar**: las
cotizaciones se refrescan solas y el refresco a mano sigue en Vista general.
**+ Añadir activo** se va al extremo derecho, junto al selector de tarjetas o
tabla, y deja la izquierda para los filtros y la búsqueda.

**El mapa de calor: dos mapas bien separados.** El conmutador **Activos /
Cuenta** sigue ahí, pero ahora cada lado es una pregunta distinta y se nota:

- **Activos** — cómo va el activo en el mercado. La baldosa dice el símbolo, el
  nombre, la variación del periodo y el **precio**.
- **Cuenta** — cómo va **mi dinero** metido en él. La baldosa dice el símbolo,
  el nombre, el porcentaje del periodo y **cuánto dinero es eso** —`+2,50 €`
  debajo del `+2,40 %`—, y el resumen de la barra suma lo mismo.

Las fechas —**Día**, **Semana**, **Mes**, **Año** y **YTD**— valen para los
dos: lo que cambia al pulsar el conmutador no es el plazo, es la pregunta.
Antes solo las tenía el mapa de los activos, y el de la cuenta las dejaba en
gris con el rendimiento desde la compra como única lectura. Ese rendimiento
acumulado no se pierde: está en el detalle al pasar el ratón, junto al precio,
lo invertido, el valor actual y el peso en la cartera.

El dinero movido es la diferencia con lo que valía al empezar el periodo, no el
porcentaje aplicado al valor de ahora: ese porcentaje se calculó sobre el
precio de antes, así que se pasaba. Con un +2 % la diferencia entre las dos
cuentas es calderilla; con los porcentajes de tres cifras que salen en cripto
eran decenas de euros inventados.

La escala de color se ajusta al periodo —±3 % en el día, ±6 % en la semana,
±10 % en el mes y ±25 % en el año y el YTD— y la leyenda dice en cuál está. Con
una escala fija de ±10 %, un día normal salía entero en pastel: el que más
subía y el que más bajaba se veían del mismo color.

**El mapa de calor reparte mejor el espacio.** Las baldosas se calculan con el
reparto «squarified» en vez de partir la lista en dos mitades: con la misma
cartera la peor proporción de una baldosa baja de 3,9 a 1,8, así que se acabaron
las tiras verticales donde no cabía ni el símbolo. Hay además un tamaño mínimo
de baldosa, que pagan a prorrata las grandes, para que una posición pequeña se
vea en lugar de quedarse en una raya. El cuerpo de letra del símbolo se mide
contra el ancho real de la baldosa —era lo que dejaba a Alphabet en «GO…»—, las
que tienen sitio añaden el nombre del activo bajo el símbolo («Oro» debajo de
XAUEUR) y el mapa ocupa todo el alto de la ventana, como Activos y Seguimiento.

Los importes del mapa —resumen, baldosas y detalle— se difuminan con el ojo de
la barra superior, como el resto de la aplicación.

### Corregido

**Los gráficos de Herramientas se veían mal en los temas claro y negro.** Los
colores salían de las variables de `:root`, y esos dos temas no las redefinen:
sobrescriben clases. El resultado era la paleta oscura siempre, con la rejilla
en azul marino sobre fondo claro y la leyenda casi invisible.

**El mapa de calor acumulaba escuchadores.** Cada repintado —tocar un filtro,
cambiar el tamaño de la ventana— enganchaba un `mousemove` nuevo al contenedor
sin soltar los anteriores, porque vaciarlo no quita sus escuchadores. Ahora se
engancha una sola vez.

## [2.3.1] — 2026-09-22

**Esquema de base de datos:** no lo toca (sigue en la versión **7**). Para
deshacer la actualización basta con volver a la imagen anterior.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Nada que editar a mano.

### Corregido

**El gráfico de la barra lateral se abre en grande, no dentro de la barra.**
En la 2.3.0 el botón del panel lateral incrustaba el gráfico de TradingView en
la propia columna, y ahí no se ve nada: 300 px de ancho no dan para un gráfico
de velas con sus ejes. El botón pasa a llamarse **Ver gráfico** y abre el mismo
diálogo centrado que ya usaban la ficha del activo y las tarjetas de los
planes. El panel lateral se queda siempre con la ficha —nombre, precio,
posición, invertido, P/L, precio medio y comisiones—, que es lo que sí cabe
ahí.

## [2.3.0] — 2026-09-22

**Esquema de base de datos:** sube a la versión **7** (venía de la 6). La
migración crea tres tablas nuevas (`planes_cartera`, `planes_cartera_activos`
y `planes_cartera_operaciones`) y no toca ninguna fila de las que ya había;
se aplica sola al arrancar y antes se guarda
`data/backups/auto/<portfolio>_pre-esquema-6-a-7_*.db`, exento de rotación.
Volver atrás es levantar la imagen anterior, que ignora las tablas sobrantes,
o restaurar ese fichero.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Nada que editar a mano.

### Añadido

**Planes de inversión.** Botón **Planes** en el menú superior, entre Cripto y
Herramientas. Un plan es un nombre y, debajo, los activos que se piensan
comprar y con qué operaciones. Cada operación del plan es una fila real de
Operaciones (la misma tabla que ven Cripto › Operaciones y Finanzas ›
Operaciones): al montar el plan se vinculan las que ya están abiertas con ese
activo o se crean nuevas, que nacen ahí con estado «Activo». Por eso el plan
no lleva una marca de «realizado»: lo hecho es lo que en Operaciones está
«Completado», y al completar una operación el plan lo refleja solo.

- **Pantalla.** Selector de planes y botones **Archivados** y **Crear plan**
  arriba, fijos. Cuando los planes no caben, su fila se desplaza a lo ancho
  —con rueda, arrastre y difuminado en los bordes, igual que el panel superior
  de métricas— en vez de partir en dos líneas y empujar a los botones. A la izquierda, la tabla de activos del plan con orden
  (compra, venta o mixta), cantidad, precio medio, invertido bruto y **%
  invertido** (lo realizado sobre lo planificado de ese activo); pulsar un
  activo despliega sus operaciones con fecha, par, cantidad, precio, importe,
  **% de la posición** dentro del activo y si está **realizada**, **no
  realizada** o **cancelada**. La tabla es lo único que se desplaza. A la
  derecha, una gráfica con lo realizado y lo que queda; el tooltip lista los
  activos comprados o los que faltan por comprar, con su importe y su peso. La
  tabla mide lo que midan sus filas y solo se desplaza al pasar de doce.
  Debajo, **Reparto por activo**: una barra por activo cuya longitud dice
  cuánto pesa dentro del plan —medida contra el activo más grande, no contra
  el total— y cuyo relleno verde dice cuánto de ese activo está ya comprado.
- **Crear y editar.** Popup con el nombre, un desplegable para añadir activos
  y la lista de los elegidos, que a partir de cinco se desplaza (nombre y
  desplegable quedan fuera del scroll). Pulsar un activo abre sus operaciones
  abiertas para marcar las que entran en el plan y un formulario para crear
  una nueva (orden, fecha, precio, cantidad, total y divisa; con dos de
  precio, cantidad y total se calcula el tercero). Las nuevas se guardan en
  Operaciones solo al pulsar Crear/Guardar: cancelar no deja nada.
- **Archivo.** El botón **Archivados** abre la lista de planes activos y
  archivados con **Archivar**, **Desarchivar** y **Eliminar**. Un plan
  archivado sale del selector sin borrarse. Eliminar un plan no toca sus
  operaciones.
- Los importes se suman en euros con el tipo de cambio del servidor, para
  poder mezclar en un plan activos en dólares y en euros. El módulo se puede
  apagar desde Ajustes › Módulos, como los demás.
- API: `GET`/`POST /api/planes-cartera`.

No confundir con la pestaña **Planes** de la ficha de cada activo, que sigue
igual: aquélla es una nota de precio de entrada y salida para un solo activo.

**Borrar escribiendo el nombre.** Los borrados que se llevan otras cosas por
delante ya no se confirman con un «Sí, eliminar»: hay que escribir el nombre
de lo que se borra y hasta que no cuadra el botón está apagado. Se aplica a
activo, plan (los dos), año (gastos, ingresos, ventas, dividendos, intereses,
staking y earn), cuenta remunerada, cripto/producto de staking y earn,
stablecoin, mensualidad, ganancia recurrente, inversión de mercado privado,
trade, clave de API y copia de seguridad. Borrar un portfolio ya lo pedía y se
queda como estaba. Las filas sueltas de una tabla (un gasto, un dividendo, una
compra) siguen con la confirmación de siempre.

- No distingue mayúsculas ni espacios de más, y **Intro** confirma cuando
  cuadra. Si lo que se borra no tiene nombre —una inversión recién creada, un
  trade sin moneda— sale el diálogo de siempre.
- De paso desaparecen las confirmaciones encadenadas: donde antes salían dos y
  hasta tres diálogos seguidos («¿Estás seguro?», «Segunda verificación»,
  «Confirmación final») ahora sale uno solo que pide el nombre. Los dos
  diálogos propios que ya hacían esto en Activos y en la Watchlist se retiran,
  porque el diálogo común hace lo mismo.

**Cambiar el estado de una operación desde la tabla.** En Cripto › Operaciones
y en Finanzas › Operaciones la columna **Estado** lleva un selector con Activo,
Completado y Cancelado: cambiarlo guarda solo, sin pasar por el menú de la fila
ni por el diálogo de editar. La fila se recoloca al momento —las completadas se
van a su grupo de año— y cancelar así no pregunta nada, porque se deshace
eligiendo otra vez el estado anterior; el **Eliminar** definitivo sigue en el
menú de la fila. Dejar una compra en Activo avisa si no hay saldo en la
stablecoin del par, igual que al guardar desde el diálogo.

**Años plegables en Operaciones.** Las cabeceras «Completadas <año>» recogen
sus filas al pulsarlas, igual que los activos de un plan de inversión: el
triángulo de la izquierda dice si el año está abierto, la cabecera sigue
diciendo cuántas operaciones esconde y cada página (cripto y bolsa) recuerda
los años que dejaste plegados.

**La barra lateral enseña la ficha o el gráfico.** Arriba del todo, un
conmutador **Ficha / Gráfico**: la ficha son las tarjetas de siempre (tipo,
posición, invertido, P/L, precio medio, comisiones) y el gráfico es el de
TradingView del activo elegido, incrustado en la propia barra. Lo elegido se
recuerda, y el gráfico sigue al activo que se seleccione. Un activo sin ticker
de mercado lo dice en vez de enseñar un gráfico vacío.

**Añadir activo y actualizar cotizaciones se hacen desde Activos.** Los dos
botones salen de la barra lateral, que se queda para consultar: **+ Añadir
activo** ya estaba en la página de Activos y **Actualizar** se muda a su lado.
El diálogo de alta y el refresco no cambian.

### Corregido

**Texto ilegible en los diálogos del tema claro.** El mensaje de los diálogos
de confirmación se quedó sin color propio en el tema claro y salía casi blanco
sobre el fondo blanco del diálogo. Afectaba a todos, no solo a los de borrado.

## [2.2.1] — 2026-09-19

**Esquema de base de datos:** no lo toca (sigue en la versión **6**). Para
deshacer la actualización basta con volver a la imagen anterior.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Nada que editar a mano.

### Cambiado

**Redes del Atajo, una por línea.** En Ajustes › API, «Desde qué redes se
aceptan las peticiones» deja de ser un campo de texto con CIDRs separados por
comas y pasa a ser una lista: cada red en su línea, con lo que significa al
lado («solo esta IP», «toda la red · 256 direcciones») y un botón **Quitar**
que guarda al momento. El botón **Añadir red o IP…** abre un diálogo donde se
escribe la IP del aparato y se elige **Solo esta IP** o **Toda su red** (la
/24 de esa IP); quien sepa CIDR puede escribir la red directamente y se guarda
ajustada a su máscara (`192.168.1.5/24` → `192.168.1.0/24`). Debajo, «Añadir
sin teclear» ofrece la IP del navegador y las que el servidor ha rechazado.
Con la lista vacía se vuelve a los rangos de `config.ini`, y la propia lista
dice cuáles son. El botón «Permitir» de las IPs rechazadas abre este mismo
diálogo.

**Calendario del dinero, más sitio para los meses.** Las cuatro tarjetas del
resumen anual (Ingresos, Gastos, Mensualidades, Balance) son más bajas, y los
años van en una fila y los filtros de tipo (Todo, Gastos, Ingresos,
Mensualidades) en otra debajo.

**Tabla de movimientos más alta.** La lista de gastos y la de ingresos del mes
enseñan más filas antes de empezar a desplazarse (612 px en vez de 498).

## [2.2.0] — 2026-09-19

**Esquema de base de datos:** sube a la versión **6** (venía de la 5). La
migración añade la columna `nota` a `gastos_rows` e `ingresos_rows`, vacía en
las filas que ya había, y se aplica sola al arrancar; antes se guarda
`data/backups/auto/<portfolio>_pre-esquema-5-a-6_*.db`, exento de rotación. No
toca ni borra ninguna fila: volver atrás es levantar la imagen anterior, que
ignora la columna sobrante, o restaurar ese fichero.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Nada que editar a mano.

### Añadido

**Nota en cada gasto e ingreso.** El formulario de Añadir/Editar gasto y el de
ingreso llevan un campo **Nota** (opcional, hasta 300 caracteres). La tabla
del mes no la enseña: pulsar una fila abre un detalle con la fecha, el
concepto, el tipo, la cantidad y la nota —o «Sin nota»—, con **Editar** a
mano. El menú «···» de la fila sigue igual y no abre el detalle. El CSV del
mes incorpora la columna Nota.

**Contraseña para las claves de API del ZIP.** Con «Incluir las claves de
API» marcado, Exportar como ZIP abre un diálogo que ofrece ponerles una
contraseña (opcional: se puede seguir sin ella, como hasta ahora). Con
contraseña, las claves van cifradas con una clave derivada de ella (PBKDF2 +
Fernet, en `claves-api.cifradas.json`) y el resto del ZIP —base de datos,
ajustes, preferencias— sigue igual. Al importar un ZIP así, la aplicación pide
la contraseña antes de tocar nada; si es incorrecta lo dice y la vuelve a
pedir, y quien no la tenga puede importar el resto sin las claves.

**«Concepto» en vez de «Nombre».** La cabecera de la tabla de gastos y la de
ingresos, la etiqueta del formulario y el CSV del mes dicen Concepto, que es
lo que es. La columna de la base de datos sigue llamándose `nombre`.

**Calendario del dinero.** Gastos › Calendario enseña los doce meses del año
con lo que entró y salió cada día: los movimientos de Gastos e Ingresos en el
día de su fecha, los cargos de las mensualidades y las ganancias recurrentes en
su día de cobro. Tres chips —Gastos, Ingresos, Mensualidades— eligen qué se ve,
solos o combinados, y cada importe lleva el color de su tipo. Pulsar un día
lista sus apuntes con el balance; sin día elegido, el panel lateral resume el
año y los próximos cargos. Arriba, cuatro tarjetas con ingresos, gastos,
mensualidades y balance del año. No guarda nada: lee los mismos datos que las
pantallas de Gastos e Ingresos, así que lo que se apunte allí aparece aquí.

**El Atajo de iOS se monta en cuatro pasos.** Ajustes › API › Atajo de iOS
deja de ser un bloque de texto con botones sueltos y pasa a ser una lista de
cuatro pasos —clave de firma, desde dónde se acepta, instalar en el iPhone,
comprobar—, cada uno con un círculo que dice en qué estado está (verde hecho,
ámbar pide algo, rojo roto, gris aún no), una línea que dice qué, y el botón
que lo resuelve al lado. La dirección que llevará el atajo tiene su botón de
**Copiar**. Las redes, el interruptor de la firma y los avisos largos quedan
en un desplegable «Redes, firma y detalles», que **Editar redes** abre
directamente. Las dos secciones técnicas de Ajustes —HTTPS y Atajo— se pintan
bien en el tema claro, que hasta ahora les dejaba las cajas negras.

**Las IPs rechazadas, en el paso 2, con un botón que las permite.** El panel
lista las direcciones que el filtro ha rechazado desde que arrancó el servidor
—cuándo, qué ruta y cuántas veces— con **Permitir** (la IP) y **Su red** (la
subred `/24`). Un toque y se guarda: no hay que escribir nada ni pasar por
«Guardar acceso». Es lo que hacía falta cuando el iPhone llega desde otra
subred de la misma wifi (invitados, un punto de acceso con su propio DHCP):
antes había que ir al log a buscar `rechazada desde`, y escribir mal la máscara
(`172.16.1.0/32` en vez de `/24`) dejaba al móvil igual de fuera. Se parte de
los rangos que se están aplicando, así que permitir una IP nueva nunca quita
la wifi que ya estaba.

### Cambiado

**La ficha del activo abre en «Todos».** La pestaña que junta compras spot y
operaciones spot pasa a ser la primera y la que se ve al abrir la ficha, y ya
no desaparece cuando solo hay un origen: con una sola procedencia lista esas
filas, y sin ninguna lo dice. Compras spot, Operaciones Spot y el resto siguen
donde estaban.

**Las redes permitidas de fábrica son las tres privadas enteras.** `[atajo]
redes_permitidas` pasa de `192.168.1.0/24, 10.0.0.0/24` a `192.168.0.0/16,
10.0.0.0/8, 172.16.0.0/12`: cualquier subred de una wifi doméstica y cualquier
túnel de WireGuard entran sin tocar nada. Ninguno de esos rangos se alcanza
desde Internet, y la firma sigue siendo la barrera que prueba quién escribe.
Quien tuviera el valor anterior escrito en su `config.ini` o guardado desde
Ajustes no cambia de comportamiento. El tope de rangos del panel sube de 20 a
50.

### Corregido

**Coste de las operaciones spot completadas.** En Cripto › Operaciones el
«Total» va sin la comisión en €: lo que sale de la cuenta es Total + comisión,
igual que el saldo bloqueado de una compra activa. La 2.1.4 lo valoraba con
precio de orden × cantidad y dejaba el Total fuera. Ahora el lote de una
operación completada suma el Total y la comisión en € al invertido bruto, la
comisión entra en COMIS. y el neto queda en el Total. Si la operación no tiene
Total se recurre a precio × cantidad.

## [2.1.4] — 2026-09-17

**Esquema de base de datos:** no lo toca (sigue en la versión **5**). Para
deshacer la actualización basta con volver a la imagen anterior.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Nada que editar a mano.

### Corregido

**Precio medio de compra con operaciones spot completadas.** El lote de una
operación completada (Cripto › Operaciones) se valoraba con el campo «Total»,
que se teclea a mano y unas veces incluye la comisión en € y otras no, y esa
comisión no se descontaba en ningún sitio: la columna COMIS. marcaba 0,00 € y el
precio medio salía por encima del precio de orden (85,13 € en una compra a
85,00 €). Ahora el lote vale precio de orden × cantidad más la comisión en €,
igual que una compra spot, y esa comisión entra en COMIS. y se descuenta del
invertido neto. El precio medio vuelve a coincidir con el precio de ejecución.
Si la operación no tiene precio se sigue usando el «Total».

## [2.1.3] — 2026-09-17

**Esquema de base de datos:** sube a la versión **5** (venía de la 4). La
migración borra la tabla `dca_planes` y se aplica sola al arrancar; antes de
tocarla se guarda `data/backups/auto/<portfolio>_pre-esquema-4-a-5_*.db`, exento
de rotación. **Esta migración borra datos**: los planes DCA guardados se pierden
y no hay paso inverso, así que volver atrás es levantar la imagen anterior y
restaurar ese fichero. Las compras de la ficha no se tocan.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Nada que editar a mano.

### Añadido

**Pestaña «Todos» en la ficha del activo.** Junta en una tabla ordenada por fecha
las compras spot y las operaciones spot completadas, con una columna que dice de
dónde sale cada fila. Aparece solo cuando hay más de un origen que mezclar.

### Eliminado

**Se retiran los planes de aportación periódica (DCA).** Se va la pestaña de la
ficha del activo, su tabla `dca_planes` con los planes guardados y `/api/dca`.
Los planes de inversión se quedan como estaban.

### Cambiado

- La barra de métricas de arriba se puede desplazar de lado: arrastrando con el
  botón izquierdo, con la rueda del ratón o con su barra, que antes estaba
  oculta. Lo que quedaba tapado por el panel lateral o por el borde de la
  pantalla ya se alcanza.
- Pulsar un activo en el panel lateral abre su ficha, en vez del gráfico.
- Todos los botones de añadir fila dicen lo mismo, «Añadir fila»: había once que
  llevaban un «+» delante y tres que no.
- Los filtros de Planes usan el mismo estilo que los del resto de la aplicación.
- La tarjeta de Ganancia / Pérdida ya no estira de alto toda la fila de la
  cabecera cuando el activo está en otra moneda: el desglose activo/divisa va en
  la misma línea que el importe.
- Compras spot deja de tener columna «Exchange» en los activos cripto.

---

## [2.1.1] — 2026-09-14

**La sesión deja de cerrarse sola y cada aparato tiene la suya.** Pasaban dos
cosas. La cookie no era permanente —sin fecha de caducidad—, y eso el navegador
lo interpreta como «bórrala al cerrar»: en el móvil, donde las pestañas se
cierran solas, cada vuelta a la aplicación era volver a entrar, y daba la
impresión de que abrir sesión en un aparato echaba al otro. Y por debajo,
`config.ini` traía de fábrica un cierre por inactividad de cuatro horas y un
tope de doce desde el login, así que hasta la sesión del portátil se caía a lo
largo del día.

Ahora la cookie lleva un año de vida y cada login es una sesión independiente:
el móvil, el portátil y una pestaña en el trabajo conviven, y cerrar sesión en
uno solo cierra ese. Lo que las echa a todas sigue siendo cambiar la
contraseña. El cierre por inactividad pasa a **Ajustes › Seguridad › Cierre por
inactividad**, con «No cerrar» por defecto; es el mismo ajuste que ya existía
en Cuenta como «Bloqueo por inactividad», solo que ahora lo comprueba también
el servidor en cada petición —antes solo lo hacía un temporizador de la pestaña
abierta— y admite hasta un día. El tope absoluto desde el login se queda en
`config.ini` como freno opcional del despliegue, apagado por defecto.

**El Atajo de iOS avisa cuando el servidor le dice que no.** Atajos no trata
un 403 o un 404 como un error: se queda con el JSON del fallo, «Obtener valor
del diccionario» no encuentra la clave y sale vacío, y «Elegir de la lista»
con una lista vacía no pregunta nada y sigue. Con el filtro de red rechazando
al móvil —o con la función apagada—, el atajo se saltaba la base de datos y la
categoría, pedía concepto e importe, mandaba un cuerpo vacío y terminaba con
la notificación de «Apuntado» sin haber apuntado nada. Ahora, después de cada
llamada al servidor, comprueba que ha llegado lo que esperaba y, si no, enseña
el mensaje de error del servidor («Origen no autorizado», «Recurso no
encontrado», «Firma inválida»…) y se detiene ahí. Hay que **volver a descargar
el atajo desde Ajustes › API** para tener la versión con las comprobaciones.

**El auto-backup se ve y se puede restaurar.** Con una frecuencia puesta en
Ajustes, la copia automática sí se hacía, pero no era la misma que la del
botón: dejaba un `.db` por portfolio en `data/backups/auto/`, una carpeta que
la lista de «Copias de seguridad» no mira y desde la que no hay botón de
restaurar. Para quien la tenía activada era como si no existiera. Ahora el
scheduler hace exactamente la copia de «Crear backup ahora» —todos los
portfolios, ajustes, preferencias y manifest— en `data/backups/`, con `_auto`
en el nombre. Sale en la misma lista con una etiqueta, se restaura con el mismo
botón y la rota el mismo «Límite de backups».

Lo que quedaba en `data/backups/auto/` no se toca: las copias previas a una
migración de esquema siguen ahí, exentas de rotación, y los `.db` diarios de
la versión anterior se siguen leyendo como último recurso si la base activa
aparece dañada al arrancar. Ese camino de emergencia lee ahora también los
zips.

**El ojo de la pantalla de acceso vuelve a enseñar la contraseña.** El botón
llevaba su código en un atributo `onclick=`, y la Content-Security-Policy de la
aplicación no admite scripts en línea sin nonce: el navegador lo bloqueaba y lo
único que quedaba era un aviso en la consola. Pulsarlo no hacía nada. Ahora el
manejador va en un `<script>` con el nonce de cada petición, que es como ya se
hacía con el botón de imprimir del informe de renta, y la vista de login lo
rellena igual que `index.html`.

**Esquema de base de datos:** no se toca. Sigue en la versión 4, así que deshacer
esta actualización es volver a la imagen anterior, sin tocar los datos.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Nada que editar a mano. Las sesiones abiertas con la 2.1.0
siguen valiendo, pero solo las que se abran a partir de ahora sobreviven al
cierre del navegador: conviene salir y volver a entrar una vez en cada aparato.
En `config.ini`, `[backups] max_copias` y `[seguridad]
sesion_inactividad_minutos` dejan de tener efecto —los dos se fijan ahora en
Ajustes— y `sesion_maxima_minutos` pasa a 0; si tienes el fichero editado a
mano, revisa esos tres.

### Corregido

- **La sesión se cerraba sola y no convivía con la de otro aparato.** Cookie
  permanente (un año) y sin cierre por inactividad ni tope absoluto de fábrica.
  Cada login es una sesión aparte; el logout solo cierra la suya.

- **El Atajo de iOS se para y enseña el error del servidor** en vez de
  saltarse las listas y decir «Apuntado». Cuatro bloques «Si … no tiene
  valor», uno por llamada. Receta manual de `docs/atajo-ios.md` actualizada.

- **Las copias automáticas aparecen en «Copias de seguridad».** Mismo zip que
  el botón, con la etiqueta *auto*, restaurable desde la lista. Antes iban a
  `data/backups/auto/` como `.db` sueltos, invisibles desde la aplicación.

- **Mostrar/ocultar contraseña en el login.** El botón del ojo no respondía
  porque la CSP bloqueaba su `onclick`. Pasa a un script con nonce y funciona
  con la política tal cual está, sin abrir `'unsafe-inline'`.

### Cambiado

- **«Cierre por inactividad» se muda de Cuenta a Seguridad** y lo aplica el
  servidor: vale aunque la pestaña esté cerrada o el aparato apagado. Opciones
  nuevas de 8 horas y 1 día. El valor guardado se conserva; el de fábrica es
  «No cerrar».

- **Una sola rotación.** «Límite de backups» de Ajustes gobierna las copias
  manuales y las automáticas. `[backups] max_copias` queda obsoleto; se
  mantiene en el catálogo para que un `config.ini` antiguo no dé avisos.

- **La primera pasada tras actualizar no duplica la copia de hoy.** Si en
  `data/backups/auto/` ya hay un `.db` diario de hoy, cuenta como hecha.

---

## [2.1.0] — 2026-09-10

**Los dividendos se leen por meses.** La pantalla listaba el año entero de una
tirada, y la única pista del mes era la fecha de cada fila: para ver qué se
cobró en marzo había que recorrer la lista, y para saber cuánto, sumarlo a ojo.
Ahora la tabla del año se separa en bloques por mes —cada uno con su nombre,
cuántos cobros lleva y lo que suman— y encima hay una barra de meses, como la de
Gastos, para abrir uno solo.

El mes no es un campo nuevo: sale de la fecha de cobro cada vez que se pinta la
tabla. Los dividendos que ya estaban apuntados se colocan solos en su mes al
abrir la pantalla, sin migración, sin tocar `dividendos.json` y sin nada que
rellenar a mano.

**Esquema de base de datos:** no se toca. Sigue en la versión 4, así que deshacer
esta actualización es volver a la imagen anterior, sin tocar los datos.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Nada que editar a mano. El cambio es de pantalla: lo guardado
sigue siendo lo mismo y se sigue leyendo igual, así que volver atrás tampoco
pide nada.

### Añadido

- **Barra de meses en Dividendos.** Los doce, repartiendo el ancho como en
  Gastos. El que se está viendo queda encendido y los que no tienen ningún cobro
  ese año salen apagados, que es la forma más rápida de ver dónde hay algo.
  Volver a pulsar el mes abierto —o pulsar el año— devuelve la vista del año
  completo.

- **Separadores de mes en la tabla del año.** Cada bloque abre con el mes, el
  número de cobros y el total del mes ya convertido a la moneda base, de modo
  que el reparto del año se lee sin abrir nada.

- **El periodo, escrito junto a los totales.** Encima de las tarjetas del
  lateral ahora pone de qué son: «Año completo 2026» o «Marzo 2026».

### Cambiado

- **Total dividendos e Impuestos son los de lo que se está viendo.** Con un mes
  abierto muestran ese mes; en la vista del año, el año entero, como hasta
  ahora. La métrica **€ dividendos** de la cabecera no cambia: sigue siendo la
  del año, para que abrir un mes no parezca que la cartera ha encogido.

- **La fila nueva nace en el mes que se está mirando.** Desde un mes abierto,
  «Añadir fila» trae ya puesta una fecha de ese mes. Y si se guarda con la de
  otro, la pantalla salta al mes donde ha caído, en vez de dejar la sensación de
  que no se ha guardado.

- **Las filas van por fecha de cobro** dentro de su mes. Ordenar por una columna
  desde su cabecera sigue funcionando igual; lo que cambia es que ahora ordena
  dentro de cada mes, en vez de deshacer la separación.

### Corregido

- **Una fecha en otro formato se leía como un año inventado.** El campo es texto
  libre, y `2026-03-11` daba el año «11»: aparecía un botón de año con ese
  número y el dividendo se iba con él. Ahora se leen los tres formatos que se
  pueden acabar escribiendo —`dd-mm-aaaa`, que es lo que rellena el formulario,
  `mm-aaaa` y `aaaa-mm-dd`—, y lo que no hay manera de entender se junta en un
  bloque «Sin fecha» en vez de colarse en un año que no existe.

---

## [2.0.2] — 2026-09-08

**El puerto se pregunta al arrancar, en vez de esperar a que falle.** Que el
5000 estuviera ocupado en el servidor era el tropiezo más común de una
instalación nueva, y se descubría por el peor camino: `docker-setup` se pasaba
varios minutos construyendo la imagen para terminar con el proxy negándose a
arrancar, y a partir de ahí había que averiguar en qué fichero se cambia el
puerto. Ahora lo pregunta antes de construir nada, con el que ya hay como
respuesta por defecto.

Al ir a guardarlo aparece lo otro: el `PORT` del `.env` no lo estaba usando
nadie. `docker-up.sh` y `docker-update.sh` resolvían el puerto solo con
`config.ini` y lo exportaban, y ese valor exportado gana al del `env_file` en
`docker-compose.yml`. Así que el canal que recomienda el README para configurar
una instalación —el `.env`, que es lo que sobrevive a las actualizaciones— se
veía escrito y no surtía efecto, y actualizar devolvía el puerto al de
`config.ini` sin decir nada.

**Esquema de base de datos:** no se toca. Sigue en la versión 4, así que deshacer
esta actualización es volver a la imagen anterior, sin tocar los datos.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Nada que editar a mano. Lo que cambia son los dos scripts del
host; la aplicación es la misma imagen de siempre. La pregunta del puerto solo
aparece al ejecutar `./docker-up.sh` desde una terminal: actualizando desde el
botón no se pregunta nada y se mantiene el puerto que hubiera.

### Añadido

- **`docker-up.sh` pregunta el puerto**, con el actual como respuesta por
  defecto:

  ```
  Sobre qué puerto funciona la app [5000]:
  ```

  Enter lo deja como está. Se admite cualquier número de 1 a 65535 y se vuelve a
  preguntar si no lo es, en vez de dejar que un valor imposible llegue al mapeo
  de Docker. El puerto elegido se guarda en `.env`, no en `config.ini`: ese
  fichero se distribuye con el código, y escribir ahí haría chocar el `git pull`
  de la siguiente actualización, que es justo lo que `docker-update.sh` se para
  a comprobar antes de empezar.

  Solo se pregunta si hay terminal. Sin ella —cron, un script, el vigilante de
  `tools/actualizador/`— se usa el valor de siempre y el arranque no se queda
  esperando una respuesta que no va a llegar.

### Corregido

- **El `PORT` del `.env` se ignoraba al levantar el stack con los scripts.**
  Los dos exportaban el puerto leído de `config.ini`, y `docker-compose.yml`
  toma ese valor exportado con preferencia sobre el del `env_file`. Ahora
  `docker-up.sh` y `docker-update.sh` miran primero el `.env` y solo si no dice
  nada acuden a `config.ini`, que es la misma prioridad —entorno, luego fichero,
  luego el defecto— que aplica la aplicación por dentro.

- **Actualizar cambiaba el puerto solo.** Consecuencia de lo anterior y la parte
  que de verdad molestaba: una instalación puesta en el 8080 volvía al 5000 en
  la siguiente actualización, y la dirección guardada en el móvil y en el
  portátil dejaba de responder sin que nada explicara por qué.

---

## [2.0.1] — 2026-09-08

**Cerrar sesión pasa a cerrar la sesión.** No lo hacía: `session.clear()` vacía
la cookie del navegador que la pide, y eso es todo lo que hacía. La sesión de
Flask es una cookie firmada —el servidor no guarda nada, solo comprueba la
firma—, así que cualquier **copia** de esa cookie seguía autenticando después
del logout. No había nada del lado del servidor capaz de decir «esa ya no».

Del mismo sitio salían otras tres. Una sesión no permanente no lleva ninguna
fecha de caducidad dentro del payload firmado: que el navegador borre la cookie
al cerrarse es una cortesía del cliente, no una garantía, de modo que una copia
no caducaba **nunca** —ni por inactividad ni en absoluto— mientras no cambiara
la `SECRET_KEY`. Tampoco había un identificador de sesión que revocar o
auditar. Y cambiar la contraseña no echaba a nadie, que es justo lo contrario de
lo que se espera de ese botón: si se cambia porque alguien más tiene acceso, el
cambio tenía que servir para algo.

Las cuatro son el mismo agujero visto desde cuatro sitios, y se tapan con lo
mismo: un identificador aleatorio por sesión, dos marcas de tiempo dentro de la
propia cookie que **valida el servidor** en cada petición, y un fichero pequeño
en `data/sesion/` con lo revocado. En fichero y no en memoria porque gunicorn
levanta varios workers: un `dict` de módulo lo tendría cada uno por su cuenta y
cerrar sesión en uno no la cerraría en el otro, que es exactamente el fallo que
esto viene a corregir.

**Esquema de base de datos:** no se toca. Sigue en la versión 4, así que deshacer
esta actualización es volver a la imagen anterior, sin tocar los datos.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos. Nada que editar a mano. **Al arrancar tendrás que volver a
entrar una vez**, tú y cualquier otro dispositivo con la sesión abierta: las
cookies emitidas antes de esta versión no llevan marcas de tiempo, así que no
se pueden caducar, y son precisamente las que no deben seguir valiendo. Es el
único efecto visible de la actualización.

### Añadido

- **Caducidad de sesión, comprobada en el servidor.** Dos topes independientes:
  por inactividad (`sesion_inactividad_minutos`, 240 por defecto) y absoluto
  desde el login (`sesion_maxima_minutos`, 720). El segundo existe porque el
  primero no basta: una pestaña abierta que refresca datos mantiene viva su
  sesión sola e indefinidamente. Las marcas viajan dentro de la cookie firmada
  —el cliente no puede tocarlas sin invalidar la firma— y se revisan en cada
  petición. Cualquiera de los dos a `0` desactiva ese tope; poner los dos a `0`
  deja la sesión como estaba antes de esta versión, y por eso ninguno viene así.

  La marca de actividad se reescribe como mucho una vez por minuto. Sin ese
  margen, cada petición modificaría la sesión y saldría con su `Set-Cookie`.

- **Revocación de sesiones**, en `core/sesion.py`. El logout apunta el
  identificador en una lista; cambiar las credenciales incrementa un contador de
  época que invalida de golpe todas las sesiones abiertas, sin necesidad de
  llevar un registro de cuáles son. La lista se poda sola: pasada la caducidad
  absoluta la cookie ya no vale por sí sola y guardarla no aporta nada.

### Cambiado

- **Cambiar la contraseña o el usuario cierra las sesiones de los demás
  dispositivos.** La de quien hace el cambio sigue abierta: es el único que ya
  ha demostrado conocer la contraseña nueva, y echarlo a él también convertiría
  el cambio en un cierre de sesión con pasos extra.

- **El identificador de sesión es `secrets.token_urlsafe(32)`**, nuevo en cada
  login aunque sea el mismo usuario. No `uuid4`: aunque también sea aleatorio,
  su generador no está pensado para esto y su formato invita a tratarlo como un
  identificador cualquiera.

### Corregido

- **Los dos endpoints de cambio de credenciales eran un segundo sitio donde
  probar la contraseña, y no tenían freno.** Ambos validan `currentPassword`,
  pero el bloqueo por intentos fallidos solo cubría `/login`: sondear aquí solo
  chocaba con el límite general de escrituras, dos órdenes de magnitud más
  holgado. Pasan a compartir el contador de `/login` y responden 429 con
  `Retry-After`. Hace falta sesión para llegar, pero el escenario que importa
  —una cookie robada intentando averiguar la contraseña para cambiarla— entra
  justo por ahí y no por el formulario.

- **`auth.setup` estaba en la lista de endpoints públicos sin corresponder a
  ninguna vista** (el alta inicial es el script `admin/setup_password.py`, no una
  ruta). No abría nada hoy, pero dejaba preparado que el día que alguien añadiera
  un `setup` al blueprint naciera fuera de `require_login` sin querer. Retirada.

---

## [2.0.0] — 2026-09-06

**Dos cosas que se hacían a ciegas dejan de hacerse a ciegas.** Actualizar era
pulsar y esperar: se reconstruía la imagen y se reiniciaba el contenedor —un par
de minutos sin servicio— aunque no hubiera nada que traer, y la única forma de
saberlo por adelantado era entrar por SSH a mirar el `git log`. Y cifrar la
conexión era accionar un interruptor y esperar lo mejor: se emitía y se
encendía a la vez, así que el navegador se encontraba de golpe un certificado
que no reconocía y cortaba —justo delante de la página desde la que había que
descargarlo—; y si un aparato seguía avisando después, el panel no sabía decir
por qué, porque solo repetía lo que se le había pedido, no lo que estaba
ocurriendo. Las dos tienen ahora una respuesta antes de pulsar y una
comprobación después.

**Por qué 2.0.0:** por el calado —la seguridad pasa a tener su propio apartado
en Ajustes y el HTTPS deja de ser un interruptor a ciegas—, no porque la
actualización pida intervención manual. No pide ninguna.

**Esquema de base de datos:** no se toca. Sigue en la versión 4, así que deshacer
esta actualización es volver a la imagen anterior, sin tocar los datos.

**Cómo se actualiza:** `git pull && ./docker-up.sh`, o el botón de
Ajustes › Datos si tienes el vigilante instalado. Nada que editar a mano, y si
ya tenías el HTTPS activo no cambia nada para ti: el certificado instalado
vale igual. Dos cosas opcionales, ninguna necesaria para que funcione:

- Si tu `.env` viene de una copia antigua de `.env.example` y todavía tiene
  `FINNHUB_API_KEY=tu_clave_finnhub`, puedes vaciar esa línea y la de
  `EODHD_API_KEYS`. Nunca se usaron —se descartan por ser valores de ejemplo—
  y así el log arranca del todo limpio.
- Las claves de API y el estado del HTTPS viven en `API/` y en `data/`, que no
  se tocan. Si en algún momento reinstalas desde cero, lo único que **no** puede
  perderse es la `SECRET_KEY` del `.env`: sin ella, `API/*.key` y
  `data/auth.dat` dejan de poder descifrarse. El procedimiento completo está en
  SECURITY.md.

### Añadido

- **El ZIP de exportar se lleva también las claves de API y las preferencias de
  la interfaz.** Restaurar en una máquina limpia dejaba la aplicación
  reconocible por dentro y ajena por fuera: las tarjetas de Ajustes en otro
  orden, cada tabla ordenada por otra columna, las métricas y los activos en
  otra vista. Todo eso vive en el `localStorage` del navegador, que el servidor
  no ve; ahora el propio navegador lo manda al pulsar «Exportar como ZIP» y
  viaja dentro como `ui.json`. Al importar se vuelve a escribir.

  Las claves de API van aparte, en `claves-api.json`, y **solo si se marca la
  casilla**. Van sin cifrar a propósito: guardadas con la `SECRET_KEY` solo
  servirían para restaurar en un servidor que la conservara, que es justo el
  caso en el que no se habían perdido. Al importarlas se vuelven a cifrar con la
  clave de la instalación de destino, que es lo que convierte una copia en algo
  que sirve tras reinstalar de cero. Incluye la clave del Atajo de iOS.

  El precio está dicho donde se decide: marcar esa casilla convierte el archivo
  en un secreto —quien lo tenga tiene tus claves—, y el aviso está entero junto
  a la casilla, no escondido en un desplegable, porque después de descargarlo ya
  no hay dónde leerlo.


- **Paso «Emitir el certificado» (Ajustes › Seguridad › HTTPS).** Emite el
  certificado y deja la CA lista para descargar **sin tocar el puerto por el que
  estás entrando**: sigues en claro, en la misma dirección y con la misma
  sesión. Lo único que cambia es que ya hay algo que instalar.

  Por dentro, el proxy recibe una configuración con dos sitios: el de siempre en
  claro —con el `http://` escrito, para que no dependa de adivinar nada— y uno
  TLS en un puerto aparte (9443, `CADDY_PREP_PORT`) que no hace proxy a nada.
  No es una segunda puerta de entrada: es la excusa para que Caddy tenga un
  certificado que emitir. Endpoint nuevo: `POST /api/tls/preparar`, con sesión
  como el resto.

- **El certificado se descarga con el HTTPS todavía apagado.** El bloque de
  descarga e instalación aparecía solo *después* de activar, que es exactamente
  cuando ya no se podía llegar a él sin atravesar el aviso que provocaba no
  tenerlo. Ahora se enseña en cuanto existe una CA: tras emitir, y también si el
  HTTPS estuvo activo alguna vez aunque luego se apagara —la raíz vive en el
  volumen de Caddy y no se regenera, así que ahí el paso de emitir se salta—.
  Lo dice el estado: `caDisponible` en `GET /api/tls`.

- **«Activar HTTPS» se habilita cuando se ha comprobado que este aparato se fía
  del certificado**, no cuando el usuario promete que lo ha instalado. Es la
  única pulsación de este panel que puede dejar a alguien fuera, así que el
  permiso lo da una medición y no una intención: el panel le pide la página de
  comprobación al propio navegador y mira si la valida. Queda una casilla para
  confirmarlo a mano, para cuando la comprobación no se pueda hacer.

- **«Probar en este aparato»: se comprueba que el certificado funciona antes de
  encender nada.** Instalar un certificado *parece* que ha ido bien aunque no
  haya ido: Windows dice «La importación se completó correctamente» aunque lo
  hayas dejado en el almacén Personal, iOS lo instala pero no se fía hasta que
  se activa el interruptor de Ajustes de confianza, y Firefox ni mira el almacén
  del sistema. Todo eso se descubría al encender el HTTPS, o sea desde el otro
  lado del aviso.

  El puerto de emisión se queda ahora como **puerto de comprobación** y sirve
  una página fija por HTTPS con el mismo certificado. El panel se la pide al
  navegador que tienes delante: si la valida, ese aparato se fía y el HTTPS va
  a ir; si no, el intento falla y lo dice, con el HTTPS todavía apagado. Está
  publicado a propósito —esa pregunta solo la puede contestar el aparato que la
  hace, no el servidor— y sigue sin llevar a ninguna parte: no hace
  `reverse_proxy`, no lleva sesión y contesta una sola cosa. Para que el
  navegador pueda pedirla, el sitio manda `Access-Control-Allow-Origin` y la
  CSP añade ese origen —el mismo host por el que ha llegado la petición— a
  `connect-src`; sin eso la bloquearía la propia política, en silencio y
  pareciendo un fallo del certificado.

  Sigue en pie con el HTTPS ya activo, que es como se da de alta un aparato
  nuevo sin arriesgarse a que la puerta principal lo rechace. Y se vuelve a
  levantar solo si se ha caído en un reinicio: sin eso, el botón llevaba a una
  conexión rechazada, que manda a revisar el certificado cuando lo que pasa es
  que no hay nadie escuchando.

- **«Probar ahora» funciona antes de activar**, y dice cuál de las dos cosas ha
  comprobado. Con el HTTPS puesto mira el puerto de siempre; con el certificado
  emitido y todavía apagado, el de comprobación, que sirve el mismo certificado.
  Comprobar solo después de haberse jugado la sesión no es comprobar, es hacer
  la autopsia. Si el sitio de comprobación se ha caído en un reinicio, se vuelve
  a levantar solo al pulsar.

- **No se puede activar el HTTPS con un certificado que no cubra la dirección
  por la que estás entrando.** Es la única forma de quedarse fuera y nunca es lo
  que se pretendía: si entras por `192.168.1.50` y el certificado se emitió para
  `localhost`, al saltar a `https://` tu propio navegador rechaza la conexión y
  la pantalla desde la que se arregla queda detrás del aviso. Ahora el panel lo
  avisa mientras escribes —con un botón que añade esa dirección— y el servidor
  lo rechaza con un 400 que dice qué nombre falta. `localhost` y `127.0.0.1` no
  hace falta escribirlos: van siempre en el certificado.

- **El Atajo puede funcionar sin firma, si lo pides (Ajustes › API).** La firma
  HMAC exige que el iPhone tenga la clave del servidor, y cuando esa clave se
  pierde —una reinstalación, un backup que no la llevaba— lo que pasa no es que
  alguien entre: es que te quedas sin poder apuntar un gasto hasta que vuelvas a
  montarlo todo. Ahora hay un interruptor para aceptar las peticiones sin firma,
  y un campo para escribir **desde qué redes** se aceptan, que hasta ahora solo
  se podía tocar en `config.ini`.

  Lo que se pierde está escrito donde se pulsa: sin firma, la petición deja de
  probar *quién* la manda y solo prueba *desde dónde* viene, así que cualquiera
  que alcance el puerto desde esos rangos puede escribir en la base de datos. El
  valor de fábrica es exigirla, quitarla pide confirmación diciendo el alcance
  exacto, queda escrito en el log al arrancar —como el aviso de HTTPS apagado— y
  el estado del panel lo dice en todo momento.

  La otra barrera no se toca: el filtro de red sigue siendo obligatorio y sigue
  siendo fail-closed. Sin rangos válidos no entra nadie, con firma o sin ella. Y
  vaciar el campo de redes no cierra la puerta, vuelve a lo que diga
  `config.ini`: un botón cuyo único efecto fuera romper el Atajo sin avisar no
  debería existir. Lo guardado vive en `data/atajo/acceso.json`, fuera de
  `config.ini`, que se sobrescribe en cada `git pull`.

- **El panel dice con qué IP te ve el servidor** (Ajustes › API). En Docker hay
  un proxy delante siempre, así que la IP que ve la aplicación es la de Caddy
  salvo que `PROXY_FIX_HOPS` esté bien puesto —lo fija `docker-compose.yml`—.
  Cuando no lo está, el filtro de red deja de discriminar nada y el síntoma
  despista: el Atajo falla desde el móvil con la IP correcta escrita en los
  rangos. Ahora se ve, y en rojo si esa IP no pasaría el filtro. Es lo primero
  que hay que mirar si se ha quitado la firma, porque entonces es la única
  barrera que queda.

- **«Probar» entiende que no haya clave cuando no hace falta.** Con la firma
  desactivada, el paso «hay clave de firma» dejaba la prueba en rojo señalando
  una avería que no existía. Ahora dice qué barrera queda en pie y termina bien.

- **Las instrucciones de Windows dicen dónde se pierde la instalación.** El
  asistente de certificados propone el almacén de la pestaña desde la que se
  abre, así que lo normal es acabar con la CA en *Personal* —donde no sirve para
  confiar en nada— y con un «importación completada» que parece que sí. Ahora el
  panel lo dice con todas las letras y explica cómo comprobar dónde ha quedado.

- **Ajustes > API gestiona el Atajo de iOS, y lo genera.** El Atajo tenía todas
  sus piezas fuera de la vista —la clave en `API/movimientos.key`, el
  interruptor y las redes en `config.ini`, el diagnóstico solo en el log— así
  que cuando fallaba, y lo que falla casi siempre es que no hay clave, la única
  forma de enterarse era entrar por SSH a leer `docker compose logs`. Ahora el
  panel trae:

  - **Estado**: si está activado, de dónde sale la clave —o por qué no hay—, las
    redes desde las que se acepta y el margen de reloj.
  - **Generar o rehacer la clave de firma** con un botón. Rehacerla no obliga a
    rehacer el atajo del iPhone: el atajo no la guarda, la pide en cada uso.
  - **Probar**, que recorre el camino entero —activado, redes, clave, firma y
    verificación— sin escribir en la base de datos y se para en el primer paso
    que falla, para señalar la avería en vez de listar síntomas.
  - **Descargar el atajo ya montado**, con la dirección de este servidor dentro.
    Pregunta base de datos, gasto o ingreso, categoría —de las que existan en
    esa base de datos—, concepto e importe; la fecha la pone el servidor con el
    día en que llega la petición.

  El `.shortcut` se genera sin firmar, porque firmarlo exige las claves de
  Apple: iOS lo acepta con «Atajos no fiables» activado, y el propio panel lo
  advierte junto a la descarga y trae la receta manual como respaldo. El fichero
  **no lleva ninguna clave dentro** —solo la dirección del servidor—, así que
  puede guardarse o pasarse por AirDrop sin exponer nada.

- **Ajustes › Datos dice si hay versión nueva antes de pulsar.** El panel lee
  `python/core/version.py` de la rama configurada en GitHub y lo compara con la
  versión instalada. Si hay algo que traer, el botón pasa a decir «Actualizar a
  la 1.9.0» y la línea nueva lleva la etiqueta **Hay actualización**; si no lo
  hay, dice **Al día** y el modal de confirmación avisa de que se reconstruiría
  la misma versión, sin novedades. Reconstruir estando al día sigue siendo
  posible —es lo que aplica un `.env` nuevo o rehace una imagen corrupta—: lo
  que cambia es que ya no se hace creyendo otra cosa.

  Cuando no se puede saber, se dice que no se sabe: **«al día» y «no he podido
  comprobarlo» no se pintan igual**, que era la forma fácil de que un fallo de
  red pareciera una respuesta.

  Esto es lo único de la actualización que la aplicación puede hacer sola,
  porque es una lectura y no un reinicio: funciona aunque el vigilante del host
  (`tools/actualizador/`) no esté instalado, y no le da ningún privilegio nuevo.

- **Botón «Comprobar si hay versión nueva».** La respuesta de GitHub se guarda
  seis horas —el panel se consulta al abrir Ajustes y cada cinco segundos
  mientras dura una actualización, y eso no puede ser una llamada saliente cada
  vez—, así que hay una forma de forzarla cuando acabas de publicar algo. Los
  fallos también se recuerdan, diez minutos: sin ello, con GitHub caído cada
  apertura de Ajustes se comería el timeout entero.

- **Sección `[actualizacion]` en `config.ini`** (con sus variables de entorno):
  si se comprueba o no, de qué repositorio y de qué **rama** —tiene que ser la
  del checkout del servidor, o estarías comparando con una versión que tu
  `git pull` no va a traer—, cuánto dura la caché y el timeout. Con
  `comprobar_version = false` el servidor no hace ninguna llamada saliente por
  esto.

  Se lee la rama y no las releases a propósito: el repositorio no publica
  etiquetas, y lo que el servidor va a instalar no es una etiqueta sino lo que
  traiga `git pull --ff-only` de esa rama. Es la respuesta a la pregunta que se
  hace quien mira el panel —«si pulso, ¿a qué versión voy?»— en vez de a una
  parecida.

- **Ajustes › Seguridad.** Pestaña propia para lo que protege la sesión: el
  HTTPS con su certificado y el cambio de contraseña, que estaban en Cuenta
  entre el nombre de usuario y el bloqueo por inactividad. Se busca por lo que
  se quiere hacer —cifrar, cambiar la contraseña—, no por dónde acabó puesto.

- **Botón «Probar ahora» (Ajustes › Seguridad › HTTPS).** Abre una conexión TLS
  de verdad contra el proxy por **cada nombre declarado** y valida el
  certificado contra la misma CA que se descarga en ese panel: dice qué nombre
  no está cubierto y cuántos días le quedan al certificado que caduca antes.

  El estado que había solo repetía lo que se pidió al activar el interruptor.
  La pregunta que de verdad se hace quien mira esa pantalla es otra —«¿me va a
  seguir avisando el navegador en el móvil?»—, y esa solo la contesta un
  handshake. Endpoint nuevo: `GET /api/tls/prueba`, con sesión como el resto.

- **El HTTPS llega preparado para encenderlo.** El campo de nombres del
  certificado ya no llega vacío ni con solo el host de la barra: trae también
  **la IP del servidor en la red local**, que es la que se olvidaba. Esa IP no
  se puede averiguar desde dentro del contenedor —ahí solo se ve la red de
  Compose—, así que la calculan `docker-up.sh` y `docker-update.sh` en el host y
  la pasan en `PORTFOLIO_LAN_IP`. Sin ella no rompe nada: se sugiere el nombre
  por el que haya llegado la petición.

  Olvidarla era el fallo silencioso de esta pantalla: el certificado se emitía
  bien, la CA quedaba instalada, y el móvil seguía avisando sin que nada
  dijera que lo que faltaba era una línea en esa lista.

- **Runbook para rotar la `SECRET_KEY`** en `SECURITY.md`. Estaba dicho el qué
  («cambia SECRET_KEY») pero no el cómo, y el orden es justo lo que importa:
  con ella se cifran `auth.dat`, las claves de los proveedores y la del Atajo,
  así que copiarlas **antes** es la diferencia entre rotar y perderlas.

### Cambiado

- **La barra de navegación separa el patrimonio del dinero que entra y sale.**
  «Gastos» pasa detrás del ojo, con una línea vertical delante que marca el
  corte, y **Ajustes** se va al extremo derecho, junto a la versión: no es una
  pestaña de las que se recorren en orden, es adonde se va a cambiar algo. El
  separador se esconde con el módulo que separa, así que apagar Gastos no deja
  una raya suelta en medio.

- **La guía del panel y el README cuentan el orden nuevo** —repasar los nombres,
  emitir, instalar en cada aparato, activar— y explican por qué son cuatro pasos
  y no dos. El aviso previo al salto a `https://` ya no dice «el navegador
  avisará hasta que instales la CA», porque a esas alturas debería estar
  instalada: ahora dice qué significa si aun así avisa.

- **«No hay clave de firma» deja de significar dos cosas distintas.** El log
  decía «no existe movimientos.key» tanto cuando el fichero faltaba como cuando
  estaba pero no se podía descifrar, porque las dos acaban en una lista de
  líneas vacía. Son averías con soluciones opuestas —generar una clave nueva, o
  recuperar la `SECRET_KEY` con la que se cifró—, y confundirlas lleva a generar
  una y perder la otra. Ahora se distinguen, en el log y en el panel.

- **El descarte de un valor de ejemplo se avisa una vez, no en cada lectura.**
  `.env.example` traía `FINNHUB_API_KEY=tu_clave_finnhub`, y la aplicación hace
  lo correcto —descartarlo, porque no es una clave—, pero lo decía cada vez que
  leía las claves, o sea en cada ciclo de precios: en un servidor con esas dos
  líneas puestas eran miles de líneas idénticas al día, y el log dejaba de
  servir para lo que está. Ahora se avisa una vez por variable y por proceso, y
  la propia línea dice que no se repetirá. El aviso sigue estando —es la
  explicación de por qué ese proveedor no responde— y el contador de claves
  ignoradas de Ajustes › API no cambia.

  El `.env.example` actual ya trae esas dos líneas vacías; esto es para las
  instalaciones que vienen de una copia anterior.

- **El healthcheck del proxy deja de llenar el log.** Preguntaba cada 30 s por
  la API de admin de Caddy, que apunta a nivel info toda petición que le llega:
  2.880 líneas al día entre las que había que encontrar las únicas que
  importan, los `POST /load` con los que la aplicación enciende y apaga el
  HTTPS. Ahora entra por donde entra un navegador —`127.0.0.1:PORT/api/health`—
  y **habla lo mismo que la aplicación**: en claro con el HTTPS apagado, y
  exigiendo cifrado cuando está encendido, en vez de dejarse un puerto suelto
  en texto plano solo para la sonda.

### Corregido

- **Los diálogos de confirmar salían descentrados con Ajustes abierto.** No se
  centran en la ventana a propósito —se alinean con el área de contenido para
  caer sobre aquello con lo que estás trabajando, y no sobre la barra lateral—,
  pero el panel de Ajustes ocupa la pantalla entera con su propia barra, así que
  ese contenido queda detrás y el diálogo aparecía desplazado respecto a lo
  único que se ve. Con Ajustes abierto, el marco pasa a ser la ventana.

- **El botón de descargar el atajo se dibujaba roto.** Usaba la clase de los
  botones de solo texto, que no trae ni caja flex ni tamaño para un icono: el
  SVG se pintaba a su tamaño natural y empujaba al texto fuera. Arreglado en la
  clase, no en ese botón, para que el siguiente con icono no repita el fallo. De
  paso, los botones secundarios dejan de partir su etiqueta en dos líneas dentro
  de una fila de acciones.

---

## [1.7.0] — 2026-09-06

**Dos sitios donde un valor podía estar diciendo una cosa mientras la
aplicación hacía otra.** Es la misma avería que en la 1.6.0 se comió las claves
de API, en sus otras dos formas: el `.env` tapando en silencio a `config.ini`, y
un precio parado en el sidebar sin decir si era porque estaba pausado a
propósito o porque el proveedor había dejado de responder.

**Esquema de base de datos:** no se toca. Sigue en la versión 4, así que deshacer
esta actualización es volver a la imagen anterior, sin tocar los datos.

### Añadido

- **El sidebar dice por qué un precio no se mueve.** Antes había tres motivos y
  un único aspecto —un número quieto—, así que distinguirlos era ir al log.
  Ahora:

  - **Pausado** (fin de semana, o fuera del horario de mercado, con «Solo
    horario de mercado» activado): el activo se ve en gris y encima de la lista
    sale una línea que dice cuál es el motivo y cuándo se reanuda —«Precios en
    pausa: es fin de semana. No se piden cotizaciones de acciones, ETF,
    comodities hasta el lunes a las 8:00»—, más «El resto se sigue
    actualizando» cuando queda algo vivo, que en la práctica es la cripto.
  - **Fallo del proveedor**: ⚠ junto al nombre, y el motivo que dio el
    proveedor —clave rechazada, cuota agotada— al pasar el ratón por encima. Es
    el único de los tres que pide hacer algo, así que es el único que lo parece.
  - **Dato viejo** (pasado el umbral de Ajustes › Umbral de cotizaciones): sigue
    en gris, como hasta ahora.

  El aviso de pausa solo sale si en la lista hay activos de un tipo pausado: en
  una cartera de solo cripto no aparece ningún sábado.

- **Aviso cuando el `.env` tapa a `config.ini`.** Si una opción que has
  **editado** en el fichero tiene además su variable de entorno puesta con otro
  valor, se dice: en el log al arrancar y, con Docker, en la terminal antes de
  levantar el stack. La precedencia no cambia —el entorno tiene que poder
  mandar, es lo que permite ajustar una máquina sin tocar el fichero
  versionado— pero deja de ser invisible, que era lo que convertía «he editado
  config.ini y no pasa nada» en una tarde perdida.

  Poner ajustes en el `.env` es el flujo que recomienda el README y no avisa de
  nada: `config.ini` se distribuye con todas las opciones escritas en su valor
  de fábrica, y una línea sin tocar no es la decisión de nadie. Tampoco se avisa
  de lo que fija el propio despliegue (`PROXY_FIX_HOPS`, las rutas de los
  volúmenes, el puerto). Un aviso que sale en cada arranque deja de leerse, así
  que sale exactamente en un caso: el fichero dice una cosa y la aplicación hace
  otra. Una prueba comprueba que esa lista de exenciones y `docker-compose.yml`
  no se separen.

### Cambiado

- **`config.ini` se monta en el contenedor.** Hasta ahora solo entraba en la
  imagen al construirla, así que editarlo con Docker no hacía nada hasta la
  siguiente reconstrucción: el fichero que se veía en el editor y el que estaba
  corriendo podían llevar semanas separados. Ahora es el mismo, y los cambios
  se aplican al reiniciar el contenedor.

- **La pausa se aplica por tipo de activo, no al refresco entero.** El panel de
  Ajustes promete que la cripto no se pausa porque opera 24/7, pero el refresco
  automático se cortaba entero: los fines de semana tampoco se actualizaba. Y de
  paso el sidebar no se repintaba, así que los precios parados no llegaban ni a
  ponerse en gris.

  Pulsar «Actualizar cotizaciones» sigue pidiendo precios de todo, pausa o no:
  quien pulsa quiere el dato, no una explicación.

- **`docker-up.sh` comprueba `config.ini` antes de arrancar.** Si falta, Docker
  crearía un *directorio* con ese nombre y lo montaría encima, dejando la
  aplicación con todos los valores por defecto y un `config.ini/` de root en el
  host. Ahora se detecta: si falta se crea uno vacío avisando, y si ya quedó
  convertido en directorio se para y se dice cómo recuperarlo.

[1.7.0]: https://github.com/FranciscoFdez05/PorfolioManager/releases/tag/v1.7.0

---

## [1.6.1] — 2026-09-05

**Las claves que se ven en Ajustes pasan a ser las que se usan.** No tenía por
qué serlo: si el `.env` definía `FINNHUB_API_KEY` o `EODHD_API_KEYS`, esas
ganaban al fichero que gestiona esa pantalla, y en ningún sitio se decía. Con
los valores de ejemplo de `.env.example` puestos —que es como sale una
instalación recién copiada— el resultado era Finnhub y EODHD en «Clave
rechazada» a perpetuidad, inmunes a cualquier cosa hecha desde la interfaz: se
podían añadir claves, borrarlas y darse de alta en otra cuenta del proveedor,
que la aplicación seguía mandando `tu_clave_finnhub` a la API.

**Esquema de base de datos:** no se toca. Sigue en la versión 4, así que deshacer
esta actualización es volver a la imagen anterior, sin tocar los datos.

### Cambiado

- **Manda el fichero de claves, no la variable de entorno.** Si
  `API/<proveedor>.key` tiene claves, se usan esas. La variable de entorno sigue
  valiendo —hay despliegues sin volumen para `API/`, que no tienen dónde
  guardarlas— pero como respaldo, no como sustituto silencioso. El orden pasa a
  ser el que se puede ver y arreglar desde la pantalla.

  **Ojo al actualizar** si tienes claves en los dos sitios a la vez: a partir de
  aquí manda el fichero. El panel dice cuál de los dos está mandando, así que se
  ve de un vistazo.

- **Los valores de ejemplo de la documentación se descartan como claves.**
  `tu_clave_...`, `CLAVE1`, `CLAVE_PRINCIPAL`, `changeme`, `your_api_key` y
  similares no son claves: su único efecto posible es romper el proveedor. Se
  ignoran vengan del `.env` o del fichero, y cada descarte queda en el log. El
  reconocimiento es deliberadamente estrecho —una clave de verdad es un token de
  veinte o cuarenta caracteres al azar, ninguna empieza por «tu_clave»— porque
  tirar una clave buena sería peor que el problema que resuelve.

- **Finnhub prueba todas sus claves, no solo la primera.** Era el único
  proveedor sin respaldo: EODHD y Alpha Vantage ya pasaban a la siguiente
  cuando una fallaba, pero Finnhub usaba siempre la primera del fichero y
  ninguna más. Con tres configuradas, que la primera estuviera caducada dejaba
  sin cotizar a todos sus activos aunque las otras dos valieran, y la pantalla
  solo sabía decir «Clave rechazada» sin poder señalar cuál de las tres era la
  mala. Ahora el panel de estado dice «Responde la clave 2 de 3».

  No rota, a diferencia de los otros dos: ahí la rotación reparte una cuota
  diaria muy corta, mientras que el límite de Finnhub es por minuto y va de
  sobra. El orden estable es preferible, porque así la clave que se usa es
  siempre la primera de la lista que funcione — la misma que enseña la pantalla.

- **Una sola función decide de dónde sale cada clave**, y de ella leen tanto los
  proveedores como la pantalla de Ajustes. Que fueran dos caminos distintos es
  lo que permitía que la lista de claves y las claves realmente usadas no
  tuvieran nada que ver: el panel enseñaba el fichero mientras Finnhub mandaba
  otra cosa. `.env.example` y el README, que presentaban fichero y entorno como
  dos opciones intercambiables, dicen ahora cuál manda.

### Corregido

- **Espaciado del panel de actualización.** La línea de la versión, el aviso
  ámbar y el mensaje de estado eran hijos directos de la tarjeta, donde el
  relleno lateral lo pone cada tipo de hijo y no el contenedor: los tres salían
  pegados al borde, el aviso encajado contra la versión y el mensaje contra el
  borde inferior.

- Una `e` suelta al final de `docker-update.sh`, de un pulsado accidental con el
  fichero abierto. Quedaba detrás del `exit 1`, así que no llegaba a ejecutarse
  nunca, pero no pinta nada en el script de actualización.

[1.6.1]: https://github.com/FranciscoFdez05/PorfolioManager/releases/tag/v1.6.1

---

## [1.6.0] — 2026-09-05

**Lo que faltaba para poder arreglar una clave rechazada sin entrar por SSH.**
La 1.5.0 dejó ver qué claves hay guardadas; faltaban las dos cosas que hacen
falta cuando una ha dejado de valer: poder quitarla, y saber si la aplicación
está usando de verdad la que estás mirando. Y, ya puestos, poder actualizar sin
abrir una terminal.

**Esquema de base de datos:** no se toca. Sigue en la versión 4, así que deshacer
esta actualización es volver a la imagen anterior, sin tocar los datos.

### Añadido

- **Cada clave se puede borrar desde la propia lista**, con la ✕ de su fila y
  una confirmación que dice cuál es y de qué proveedor. Hasta ahora una clave
  caducada o revocada solo se podía quitar entrando al contenedor a editar el
  fichero —cifrado—, así que en la práctica se quedaba ahí: el proveedor la
  seguía intentando, gastando una petición para obtener el mismo rechazo.

  Si es la última que queda, la confirmación lo avisa, porque el proveedor deja
  de actualizar precios y eso no se nota hasta el siguiente refresco.

  Se borra **por valor y no por posición**: la lista que uno tiene delante puede
  haberse quedado atrás —otra pestaña, otra sesión, una clave añadida
  entretanto— y con un índice viejo se borraría la clave equivocada sin que nada
  lo advirtiera. Por valor, o coincide o no se toca nada. El fichero se
  reescribe cifrado, como al añadir.

- **El panel avisa cuando una variable de entorno está tapando al fichero.**
  Bajo el proveedor afectado sale, en ámbar: «Estas claves salen de
  `FINNHUB_API_KEY`, en el .env del servidor, y no de `API/finnhub.key`. Lo que
  añadas o borres aquí no se usará mientras esa variable tenga valor», y cuántas
  claves del fichero se están ignorando. Esas filas no llevan ✕: no están en el
  fichero, se quitan del `.env` del servidor.

  La precedencia no cambia —hay instalaciones que se configuran solo por
  entorno— pero deja de ser invisible. `.env.example` ahora trae las tres
  variables **vacías** y explica que lo normal es poner las claves desde
  Ajustes, y el README deja de presentar fichero y entorno como dos opciones
  intercambiables.

- **Botón de actualizar en Ajustes > Datos.** Lanza `docker-update.sh` —el que
  descarga la versión nueva, la construye, comprueba que arranca y vuelve solo
  a la anterior si no— sin entrar por SSH. El panel dice la versión instalada,
  y mientras dura la actualización va informando: solicitada, reiniciando, y la
  versión con la que ha vuelto.

  **La aplicación no ejecuta el script**, porque no puede: dentro del contenedor
  no hay Docker ni repositorio, y `docker-update.sh` para y recrea el contenedor
  que lo estaría ejecutando —lo mataría justo antes de la comprobación de
  arranque y del retroceso automático, que es lo que hace que actualizar sea
  seguro—. Lo que hace el botón es dejar una señal en `data/tmp/`, y un
  vigilante del host la recoge y lanza el script desde fuera.

  Eso significa **una cosa que hay que instalar una vez en el servidor**: un
  temporizador de systemd que mira esa señal cada 30 segundos. Están hechos, con
  las instrucciones, en `tools/actualizador/`. La alternativa habitual —montar
  el socket de Docker en el contenedor— se descartó a propósito: equivale a dar
  root del host a la aplicación web.

  Mientras el vigilante no esté instalado, el panel **lo dice** en vez de dejar
  el botón girando para siempre: si nunca ha escrito su fichero de estado, sale
  un aviso de que no da señales de vida y de que hay que actualizar por SSH. El
  registro completo de cada actualización queda en `logs/actualizacion.log`.

[1.6.0]: https://github.com/FranciscoFdez05/PorfolioManager/releases/tag/v1.6.0

---

## [1.5.0] — 2026-09-05

**Ajustes › API deja de decir solo cuántas claves hay y pasa a decir cuáles
son.** Con varias claves configuradas —y con el proveedor saltando a la
siguiente cuando una se queda sin cuota— un «✓ 2 claves» no permite saber cuál
es la que está fallando, si la que se cambió ayer llegó a guardarse, ni si el
fichero que está leyendo el servidor es el que uno cree que es. Para
averiguarlo había que entrar al contenedor y descifrar el fichero a mano.

**Esquema de base de datos:** no se toca. Sigue en la versión 4, así que deshacer
esta actualización es volver a la imagen anterior, sin tocar los datos.

### Añadido

- **Las claves guardadas, listadas bajo cada proveedor.** Una fila por clave,
  numerada, con el valor **enmascarado** —las cuatro primeras letras, las cuatro
  últimas y el resto en puntos— y un **ojo** que muestra el texto completo. Se
  vuelve a pulsar y se oculta.

  El número no es decorativo: es el orden en que el proveedor las recorre cuando
  una se queda sin cuota, y el mismo con el que el panel de Estado de las APIs
  dice cuál ha respondido. «Responde la clave 3 de 4» y la tercera fila de la
  lista son ahora la misma clave.

  Con las puntas basta para distinguir una clave de otra, que es justo lo que
  hace falta para saber cuál hay que cambiar, y evita dejar los secretos
  legibles en pantalla a la espalda de cualquiera. Una clave de ocho caracteres
  o menos sale entera en puntos: enseñar cuatro y cuatro sería enseñarla toda.

- **El endpoint del listado** (`GET /api/settings/apikeys`) manda cada clave
  enmascarada y también completa, de modo que el ojo descubre el valor sin
  volver a preguntar al servidor. Eso es una decisión con un supuesto detrás, y
  conviene tenerlo escrito: **esta aplicación vive en una LAN cerrada, sin
  salida a internet y con un único usuario**. En ese escenario pedir el texto
  aparte no protege de nada —si la conexión va en claro, la segunda respuesta
  también— y a cambio mete una petición por cada pulsación.

  Si esta instalación dejara de estar aislada, esto es lo primero que habría que
  revisar: el valor entero de las claves viaja en cada carga de Ajustes. La
  respuesta va con `no-store` para que al menos no se quede por el camino, y el
  endpoint exige sesión como todo lo demás.

  Al añadir una clave, la lista se refresca sola.

[1.5.0]: https://github.com/FranciscoFdez05/PorfolioManager/releases/tag/v1.5.0

---

## [1.4.1] — 2026-09-05

**Cuando un proveedor falla, decir cuál es el problema de verdad.** Finnhub y
EODHD daban error en la pantalla y el mensaje no llevaba a ninguna parte:
«devolvió HTTP 403», «devolvió HTTP 402». Ninguno de los dos estaba caído ni
tenía la clave mal —los dos responden y las claves valen—; lo que pasa es que
sus planes gratuitos no cubren lo que se les pedía. Uno de los mensajes,
además, mentía: el panel de estado pintaba el 403 como **Clave rechazada** y
mandaba a cambiar una clave que funciona.

**Esquema de base de datos:** no se toca. Sigue en la versión 4, así que deshacer
esta actualización es volver a la imagen anterior, sin tocar los datos.

### Corregido

- **El panel de Ajustes daba por agotado a EODHD mirando solo la primera
  clave.** EODHD da 20 peticiones al día por clave —por eso se configuran
  varias, y la aplicación las va recorriendo cuando una se queda sin cuota—,
  pero el sondeo probaba siempre la primera y nada más. Con la #1 gastada, la
  pantalla decía «Cuota agotada» mientras los precios se seguían actualizando
  con las otras tres: un proveedor roto que no lo estaba, y ninguna forma de
  saberlo sin abrir los logs.

  Ahora el sondeo recorre las claves y para en la primera que responde, así que
  dice si el proveedor sirve y no si sirve la primera de la lista. Mientras esa
  responda —el caso normal— sigue costando una sola petición; solo baja por la
  lista cuando ya hay un fallo que explicar, y las claves de más que prueba son
  justo las que no tienen cuota que gastar. Si contesta una que no es la
  primera, el detalle de la fila lo dice: **operativa, pero quedan menos claves
  de las que parece**. Mismo arreglo en Alpha Vantage, que también admite
  varias y comparte el problema: su aviso de cuota llega dentro de un 200, y
  ahora se mira clave por clave.

- **El 403 se pintaba como clave rechazada.** Finnhub lo usa para «tu plan no
  cubre esto» —cualquier bolsa fuera de EE. UU., y los históricos— con la clave
  perfectamente válida. El panel tiene ahora un estado propio, **Fuera del
  plan**, en el mismo ámbar que la cuota agotada: el servicio responde, es la
  cuenta la que no llega. El 401, que sí es la clave, se queda solo con su
  etiqueta.

- **Los mensajes de error de los dos proveedores decían el código y poco más.**
  Un 402 de EODHD ahora se lee como «cuota diaria agotada», un 403 de Finnhub
  como «el plan no cubre ese mercado» y un 401 como que la clave está
  rechazada. Es la diferencia entre esperar a mañana, cambiar de proveedor para
  ese activo y entrar a poner una clave nueva.

- **Toda cotización de EODHD se etiquetaba en euros.** Su endpoint de tiempo
  real no devuelve la divisa —solo la trae el buscador—, y el código caía a
  «EUR» por defecto: un valor estadounidense a 320 USD se guardaba como 320 €.
  Y como la conversión a la divisa de la cartera mira justo esa etiqueta,
  tampoco lo convertía después: el error se quedaba dentro del dato. Ahora la
  divisa se deduce del sufijo de mercado del símbolo (`.US` → USD, `.MC` → EUR,
  `.SW` → CHF, los pares `.FOREX` por su segunda divisa, `.CC` por la que va
  tras el guion…), igual que ya se hacía con Finnhub. Londres se etiqueta
  **GBX**, que es lo que es —peniques—: decir «GBP» multiplicaría por cien el
  valor del activo, y como no hay conversión automática desde GBX, la
  aplicación lo dice en vez de inventárselo.

- **La variación por periodo pedía a Finnhub históricos que su plan no da.** Los
  endpoints de velas salieron del plan gratuito y contestan 403 pase lo que
  pase; como esa consulta los pide en paralelo para todos los activos sin
  snapshot guardado, cada vez se gastaba una tanda entera de peticiones
  condenadas al mismo error. Con el primer 403 basta: se apunta que este plan no
  tiene históricos y se deja de preguntar. La variación se calcula entonces con
  los snapshots guardados, que es lo que ya venía pasando, pero sin el gasto. Si
  se mejora el plan, un reinicio vuelve a intentarlo.

[1.4.1]: https://github.com/FranciscoFdez05/PorfolioManager/releases/tag/v1.4.1

---

## [1.4.0] — 2026-09-04

**HTTPS, y se enciende desde Ajustes.** Hasta aquí la aplicación solo hablaba
HTTP: el `POST /login` llevaba la contraseña en el cuerpo y la respuesta
devolvía la cookie de sesión, las dos en texto plano. Quien compartiera la wifi,
el switch o el punto de acceso podía leerlas y entrar.

Ahora es un interruptor en **Ajustes › HTTPS**: escribes los nombres y las IP por
las que entras, pulsas *Activar*, y en ese mismo momento se emite el certificado
y el puerto pasa a hablar solo TLS. Sin reiniciar nada, sin tocar ficheros, y
**sin cambiar la dirección**: `http://192.168.1.50:5000` pasa a ser
`https://192.168.1.50:5000`. Después, el panel te da el certificado de la CA
para instalarlo en el móvil y en el portátil, con las instrucciones de cada
sistema —incluido el paso de iOS que todo el mundo se salta, el de Ajustes ›
General › Información › Ajustes de confianza de certificados—.

**Esquema de base de datos:** no se toca. Sigue en la versión 4, así que deshacer
esta actualización es volver a la imagen anterior, sin tocar los datos.

### Añadido

- **Ajustes › HTTPS**: estado actual, lista de nombres del certificado, activar,
  desactivar y descargar la CA. Sugiere el nombre por el que has entrado, que
  desde dentro de un contenedor es la única forma de saber por dónde te llega la
  gente: es literalmente lo que tienes escrito en la barra del navegador.

  Tras activarlo, la página salta sola a `https://`. Es necesario: el puerto es
  el mismo y a partir de ese instante ya no atiende texto plano, así que
  cualquier petición posterior fallaría sin explicar por qué. Y si la respuesta a
  la propia activación se pierde —el proxy recarga con esa petición en vuelo—,
  se salta igual en vez de decir «error de red», que sería mentir la mitad de las
  veces.

- **`core/tls.py`**: el estado (`data/tls/estado.json`), la generación de la
  configuración del proxy y el cliente de su API de admin. Fuera de config.ini a
  propósito: eso es configuración de despliegue, versionada y sobrescrita en cada
  `git pull`, y esto es una decisión que el usuario toma desde la interfaz.

- **`GET /api/tls/ca.crt`**, con `Content-Type: application/x-x509-ca-cert`, que
  es lo que hace que iOS ofrezca instalarlo como perfil en vez de enseñarlo como
  texto. Pide sesión: un certificado raíz es público, pero instalarlo es decidir
  confiar en una autoridad para *todos* los sitios que visites, y servirlo sin
  autenticar invita a que alguien enlace a él desde fuera.

- **`Strict-Transport-Security`** en las respuestas, solo con el HTTPS activo.
  Sin ella, tener TLS delante no evita que la primera visita del día salga por
  HTTP y sea interceptable. Se emite únicamente con HTTPS porque puesta sobre una
  instalación en claro dejaría el nombre del host inaccesible durante un año en
  cada navegador que la hubiera visto, sin manera de retirarla desde el servidor.
  Sin `includeSubDomains`: apagarles el HTTP a los demás subdominios sería una
  sorpresa difícil de deshacer.

- **`REMEMBER_COOKIE_SECURE`, `REMEMBER_COOKIE_HTTPONLY` y
  `REMEMBER_COOKIE_SAMESITE`**, heredando la política de la cookie de sesión.
  Hoy no los usa nada —no hay «recordarme»— pero los valores de fábrica de
  Flask-Login son un año de duración, sin `Secure` y sin `SameSite`, y ese
  descuido no se vería: la aplicación funcionaría igual, solo que con una cookie
  de larga vida viajando en claro.

- **`[server] proxy_saltos`** (env `PROXY_FIX_HOPS`), que instala `ProxyFix`.
  Con un proxy delante, la conexión que ve Gunicorn sale siempre de él, así que
  `request.remote_addr` valdría la IP del proxy en **todas** las peticiones. Y de
  esa IP dependen el límite de escrituras, el bloqueo tras N intentos fallidos de
  login y el filtro de red del Atajo de iOS: sin esto, un solo atacante agotaría
  el cubo de todo el mundo y el bloqueo por intentos fallidos dejaría fuera a
  cualquiera que llegase por el mismo proxy. En Docker lo fija
  `docker-compose.yml` a 1; sin Docker no hay proxy y sigue en 0, que es lo
  correcto: ahí las cabeceras `X-Forwarded-*` las pone quien quiera.

- Aviso en el log de arranque cuando se sirve en claro, y avisos de configuración
  para las dos combinaciones a medias: `https_activado` sin `proxy_saltos` (todas
  las IP serían la del proxy) y `proxy_saltos` sin `https_activado` (la cookie
  sale sin `Secure`).

### Cambiado

- **El stack pasa a ser dos contenedores.** Caddy va siempre levantado y es él
  quien publica el puerto; la aplicación deja de publicarlo y solo se llega a
  ella a través del proxy. Con el HTTPS apagado hace de simple pasarela en claro
  y todo se comporta igual que antes.

  Está delante y no dentro porque encender el TLS desde la interfaz exige
  reconfigurar algo en caliente, y gunicorn lee el certificado al arrancar. Y no
  se levanta bajo demanda porque arrancarlo desde la aplicación pedía montarle el
  socket de Docker, que es root sobre el host: un agujero peor que el que esto
  viene a tapar.

  Que la aplicación no publique su puerto es parte de la protección: si siguiera
  abierto en la LAN, bastaría escribirlo en la barra para saltarse el TLS.

- `docker-update.sh` comprueba la salud por `https://` y por `http://`. El
  puerto es el mismo en ambos casos y el script no sabe —ni tiene por qué saber—
  en qué estado quedó el HTTPS; comprobando solo `http://`, una instalación con
  HTTPS activo daría toda actualización por fallida y volvería atrás sola.

- `localhost` y `127.0.0.1` entran siempre en el certificado, se escriban o no.
  Por ahí pasan el healthcheck del contenedor y la comprobación de
  `docker-update.sh`, y Caddy rechaza la conexión si el nombre no tiene sitio.

- `docker-up.sh` comprueba que el proxy esté en marcha antes de anunciar la URL:
  ahora es la puerta de entrada, y su fallo típico no es tardar sino no arrancar
  porque el puerto ya está ocupado en el host.

- El cableado de `ProxyFix` vive en `core/seguridad_app.py` y no en `server.py`,
  por el mismo motivo que el resto de esa capa: la suite tiene prohibido importar
  `server`, así que ahí no lo habría comprobado nadie. De qué IP se cree que
  viene una petición lo decide todo lo demás.

---

## [1.3.1] — 2026-09-03

Ajustes gana un panel que dice **si los proveedores de cotizaciones responden**.
Cuando un activo se queda con el precio de ayer, el sidebar lo apaga pero no
explica por qué: hasta ahora había que abrir los logs del contenedor para saber
si se había agotado la cuota, si la clave ya no valía o si el servicio estaba
caído.

**Esquema de base de datos:** no se toca. Sigue en la versión 4, así que deshacer
esta actualización es volver a la imagen anterior, sin tocar los datos.

### Añadido

- **Estado de las APIs**, en Ajustes › API, encima del contador de peticiones.
  Una fila por proveedor —Finnhub, EODHD, Alpha Vantage, Yahoo Finance y el tipo
  de cambio— con lo que hay que hacer en cada caso, que es lo que el contador de
  llamadas no podía decir: **Operativa** (con el tiempo de respuesta al lado,
  que es lo que distingue «va bien» de «va bien pero tarda cuatro segundos»),
  **Sin clave**, **Clave rechazada**, **Cuota agotada** o **No responde**. El
  código HTTP concreto queda en el título de la fila.

  Cuota agotada y clave rechazada salen en ámbar y no en rojo a propósito: el
  servicio responde, es la cuenta la que no da más, y es lo único de los cinco
  casos que se arregla desde esta misma pantalla.

  Alpha Vantage necesita mirar el cuerpo de la respuesta: devuelve **200 con una
  nota** cuando se acaba el límite diario, así que juzgando por el código HTTP
  saldría «Operativa» justo en el caso que este panel existe para detectar.

  Los cinco se comprueban a la vez, con seis segundos de espera: en serie serían
  cinco timeouts encadenados —medio minuto largo con todo caído— y aquí hay
  alguien mirando la pantalla.

  **El sondeo gasta cuota de verdad**, así que cuenta en «Peticiones API hoy» y
  el resultado se guarda un minuto: refrescar en bucle no puede acabar siendo el
  motivo de que se agote la cuota. Por eso el panel dice de cuándo es el dato en
  vez de fingir que se acaba de comprobar, y solo «Comprobar ahora» fuerza una
  comprobación nueva. Sin clave configurada no se llama al proveedor: sería
  gastar una petición para obtener un 401 previsible, que además se leería como
  «clave rechazada» cuando lo que hay es un hueco.

  El endpoint (`GET /api/stats/api-estado`) exige sesión como el resto: sondear
  sin ella sería una forma gratuita de gastarle la cuota a otro.

[1.3.1]: https://github.com/FranciscoFdez05/PorfolioManager/releases/tag/v1.3.1

---

## [1.3.0] — 2026-09-03

La pantalla de **Mensualidades** deja de mentir sobre lo que cuestan las
suscripciones y pasa a poder mirarse como un calendario del año. Y se arregla
que editar un activo fallara siempre, borrando de paso su histórico de compras.

**Esquema de base de datos:** sube a la versión **4** (venía de la 3). La
migración añade una columna a `mensualidades` y se aplica sola al arrancar;
antes de tocarla se guarda `data/backups/<portfolio>_pre-esquema-3-a-4_*.db`,
exento de rotación. Volver atrás es levantar la imagen anterior y restaurar ese fichero.

### Corregido

- **Una mensualidad pausada seguía sumando su coste mensual.** La fila decía
  «Pausada» y a la vez ponía 10,00 € en la columna de coste mensual, que además
  entraba en el total de la tabla: el resumen contaba como gasto fijo lo que se
  había dejado de pagar. Ahora el coste mensual de una pausada es «—» y queda
  fuera del total, y pausar vacía los cargos de los meses que quedan por
  delante —respetando el del mes en curso si su día ya pasó—. Como la tabla
  anual, Métricas y Ahorro leen esos importes por mes, los tres se corrigen con
  ello. Reactivar los devuelve desde el mes en curso, siguiendo el ritmo de la
  frecuencia para que una trimestral no se descoloque.
- El coste anual sí sigue contando lo que una pausada cobró antes de pararse:
  es dinero que salió de la cuenta y borrarlo del año falsearía el gasto de los
  meses en que estuvo activa.
- **Editar un activo fallaba siempre**, dijeras lo que dijeras: cambiar el color
  respondía «No se pudo actualizar el nombre del activo». El guardado sí llegaba
  al servidor; lo que reventaba era la línea siguiente, al cerrar el diálogo,
  contra tres variables que habían quedado declaradas `const` en
  `js/core/app-core.js` y que asigna `js/cartera/assets.js`. Como el ámbito
  global de la página es uno solo pero el linter analiza fichero a fichero, el
  `--fix` de un `prefer-const` las convirtió en constantes sin que nada avisara
  hasta la ejecución. Con ellas se habían roto también **crear un activo** y
  **reordenarlos arrastrando**, con el mismo síntoma: la acción se hacía y la
  pantalla decía que no.
- **Editar la cabecera de un activo borraba sus compras.** Guardar reescribe el
  activo entero, y al editar desde la vista de Activos se enviaba un activo sin
  filas —se leían de una tabla que no está en pantalla—, así que cambiar el
  color se llevaba por delante todo el histórico y respondía «ok». Ahora la
  edición parte del activo completo, y el servidor conserva las compras y las
  conversiones que no vengan en el cuerpo. Mandar una lista vacía sí las vacía:
  es como se borra la última fila desde la tabla.
- El aviso de una edición fallida **dice qué ha fallado**: habla de los cambios
  del activo en vez de solo del nombre, repite el motivo que dio el servidor y
  sale en el propio formulario, que se queda abierto para corregir, en lugar de
  en un `alert` que lo tapaba.

### Seguridad

- **Un `portfolios.json` manipulado dentro de un ZIP importado podía sacar la
  base de datos activa del volumen de datos.** De su campo `active` sale el
  nombre del fichero `.db` que se abre al arrancar, y no se validaba: un valor
  como `../../../../tmp/principal` desviaba la base activa fuera de `data/`, se
  persistía —así que el desvío se repetía en cada arranque— y las copias de
  seguridad seguían mirando `data/portfolios/`, quedándose sin los datos vivos.
  Los `.db` y las preferencias del ZIP ya se filtraban por nombre; faltaba el
  índice, y hacía falta desde que «Importar ZIP» acepta un archivo que no ha
  generado esta instalación.

  Se cierra en los dos sitios: al restaurar se rechaza el índice cuyo `active`
  —o el `id` de cualquier portfolio listado— no sea un identificador admisible,
  y se dice en la lista de entradas ignoradas en vez de restaurar a medias en
  silencio; y al arrancar, `init_portfolios` pasa el id por la misma
  comprobación que ya usaban borrar y cambiar de portfolio, que era justo la que
  no se estaba aplicando ahí. Lo segundo protege también a un fichero que ya
  estuviera en disco.

### Añadido

- **Una prueba que carga la página entera.** El fallo de la edición de activos
  no lo podía ver ningún linter: analiza fichero a fichero, y estos scripts
  comparten un único ámbito global. `tests-js/pagina-completa.test.js` carga los
  29 módulos de `js/` en el orden de `index.html` y comprueba lo que solo existe
  con todos juntos: que la página cargue —dos declaraciones del mismo nombre en
  ficheros distintos matan el segundo script entero— y que las globales que un
  módulo declara y otro asigna se puedan seguir escribiendo.
- **Día de cobro distinto según el mes.** Hasta ahora una mensualidad tenía un
  único día para todo el año, y eso no es lo que hace el banco: el cargo se
  mueve con los festivos o al cambiar la forma de pago. En el formulario, cada
  mes lleva su propio recuadro de día junto al importe; el que se deje vacío
  usa el día de renovación general. La tabla avisa de cuántos meses se salen de
  la norma y el próximo cobro ya se calcula con el día real de cada mes.
- **Calendario de cobros del año.** Junto a «Tabla», en la propia pantalla de
  Mensualidades, con los doce meses a la vez: cada día cobrado se marca con su
  importe, distinguiendo lo ya pasado de lo que queda por venir, y al pulsarlo
  se abre el detalle de qué suscripciones se cobraron ese día. Sin ningún día
  seleccionado, el panel resume el año —cobrado, por cobrar y los siguientes
  cargos—. Respeta el buscador y los filtros de la tabla, y «Descargar CSV»
  baja desde aquí un cargo por línea con su fecha, para cuadrarlo con el banco.
- Los dos primeros recuadros del resumen dejan de ser el mismo número dividido:
  **«Coste mensual»** es lo que se cobra ahora (sin las pausadas) y **«Coste del
  año»**, los cargos de todo el año con su media mensual al lado.

[1.3.0]: https://github.com/FranciscoFdez05/PorfolioManager/releases/tag/v1.3.0

---

## [1.2.0] — 2026-09-02

**Esquema de base de datos:** no se toca. Sigue en la versión 3, así que deshacer
esta actualización es volver a la imagen anterior, sin tocar los datos.

### Corregido

- **Importar una copia de seguridad desde «Importar ZIP» no restauraba nada** y
  decía que sí. Buscaba el `.db` en la raíz del zip, que es donde lo pone el
  export de una sola cartera; una copia de seguridad los guarda bajo
  `portfolios/`, así que no encontraba ninguno, restauraba solo los ajustes y
  respondía «importado correctamente». Ahora reconoce el formato y lo restaura
  con el mismo código que Ajustes → Restaurar, copia previa incluida.
- **«Importar portfolio» solo aceptaba el `.db` suelto.** Al elegir el ZIP que
  genera «Exportar ZIP» —de la propia aplicación— contestaba «no es una base de
  datos SQLite válida». Ahora saca la base del zip; si el zip trae varias
  carteras, dice cuáles y manda a Restaurar, que es lo que las recupera todas.
- Un ZIP sin nada reconocible ya no responde «ok»: se rechaza diciendo qué
  ficheros valen.
- La importación avisa cuando ha sido **parcial**, en vez de darla por buena, y
  recarga la página al terminar: lo que había en pantalla ya no eran los datos
  de la base.

### Añadido

- **La versión se ve en la interfaz**, al final de la barra de pestañas, en
  pequeño y apagada. Saber qué hay desplegado obligaba a abrir `/api/health` o a
  mirar el log del contenedor, justo cuando uno quiere confirmar de un vistazo
  que la actualización ha entrado. La sustituye el servidor al servir la página,
  igual que el nonce de CSP: sin una petición extra en cada carga y sin el hueco
  visible mientras llegaba la respuesta.

[1.2.0]: https://github.com/FranciscoFdez05/PorfolioManager/releases/tag/v1.2.0

---

## [1.1.1] — 2026-09-02

Correcciones de la ejecución en Docker sobre Linux. En el equipo de desarrollo
la aplicación es **un** proceso que además es dueño de la carpeta del proyecto;
en el servidor son **dos workers** de gunicorn escribiendo en volúmenes montados
desde el host, con el propietario y los permisos del host. Todo lo que sigue
solo se manifiesta en el segundo caso, y el síntoma era siempre parecido: la
aplicación arranca, se ve y se navega —leer no necesita permiso de escritura—
pero no guarda.

**Esquema de base de datos:** no se toca. Sigue en la versión 3, así que deshacer
esta actualización es volver a la imagen anterior, sin tocar los datos.

### Corregido

- **No se podía crear ninguna copia de seguridad, ni guardar los ajustes ni las
  claves de API.** El contenedor corría con un usuario de sistema creado dentro
  de la imagen, que no tiene por qué poder escribir en un volumen que pertenece
  al usuario del host. Ahora adopta el uid/gid del dueño del volumen de datos —o
  el `PUID`/`PGID` de `.env`—, así que escribe con permiso y lo que crea sigue
  siendo del usuario del servidor, que puede copiar `data/` sin `sudo`.
- **El error no decía qué pasaba.** «Error al crear backup» tapaba por igual un
  problema de permisos, un disco lleno, un sistema de ficheros de solo lectura y
  una base de datos bloqueada. Los fallos de disco se traducen ahora a su causa
  y al siguiente paso, y la traza completa va al log.
- **Temporales que aparecían como portfolios.** Las copias, exportaciones e
  importaciones dejaban ficheros `.db` a medio escribir dentro de
  `data/portfolios/`, que es donde el proyecto busca los portfolios con
  `glob("*.db")`: una importación en curso podía acabar dentro de un backup como
  si fuera una cartera más. Ahora van a `data/tmp` y no los recoge ningún
  listado.
- **Temporales con el mismo nombre en los dos workers.** `portfolios.tmp`,
  `<portfolio>.repair.db` o `<backup>.tmp` eran el mismo fichero para todos los
  procesos, y los dos workers hacen ese trabajo a la vez al arrancar: lo que se
  renombraba sobre el destino podía ser la mezcla de dos escrituras. Cada
  temporal lleva ahora proceso, hilo y un aleatorio.
- **Migración del esquema por duplicado.** El bloqueo que impedía dos `ALTER
  TABLE` simultáneos era de hilos, no de procesos, así que no protegía de los
  dos workers. Los pasos de migración son idempotentes uno a uno, pero el que
  reconstruye tablas no es reentrante. Ahora se toma un bloqueo entre procesos y
  migra solo uno.
- **Copia automática hecha dos veces.** El hilo horario de copias corría en cada
  worker: los dos verificaban, copiaban y rotaban los mismos ficheros en
  paralelo. Ahora la hace el primero que llega y el otro se la salta.
- **El contador de llamadas a la API enseñaba la mitad.** Vivía en memoria de
  cada worker, así que Ajustes mostraba las de quien contestara la petición, y
  un número distinto en cada recarga. Con una cuota diaria por delante, eso
  llevaba a pasarse sin saberlo; el recuento es ahora único y compartido.
- **Restauración con escrituras a medias.** `ajustes.json`, las preferencias y
  `portfolios.json` se sobrescribían truncando el fichero antes de escribirlo:
  un corte a mitad dejaba un JSON inválido, que se lee en silencio como «sin
  ajustes». Ahora se escriben de forma atómica y con fsync.

### Añadido

- **`PUID`/`PGID` en `.env`** para fijar con qué usuario escribe el contenedor.
  Sin ellos adopta el dueño de `data/`, que es lo que deja preparado
  `docker-setup`.
- **Diagnóstico de almacenamiento.** Al arrancar se registra la ruta que ha
  resuelto la aplicación para cada directorio de datos y si puede escribir en
  ella; con la sesión iniciada, `GET /api/health` lo publica junto al uid/gid del
  proceso. Es lo primero que mirar cuando algo no se guarda.
- **El contenedor se niega a arrancar si no puede escribir en `data/`**, con el
  `chown` exacto que hay que ejecutar. Antes arrancaba y fallaba en cada
  guardado, que es mucho más difícil de diagnosticar.
- **CI que levanta el contenedor de verdad**: comprueba que responde, que crea
  la base de datos dentro del volumen del host y con su usuario, y que se niega
  a arrancar —explicando por qué— si el volumen es de solo lectura. Construir la
  imagen no detectaba nada de esto.
- 49 pruebas nuevas: escritura atómica, bloqueo entre procesos, detección de
  directorios no escribibles, traducción de los errores de disco y contador de
  API compartido.

### Cambiado

- `docker-setup` y `docker-update.sh` crean `data/`, `logs/` y `API/` con tu
  usuario antes de levantar el stack. Si no existen, los crea el demonio de
  Docker como `root` y ni el contenedor ni tú podéis escribir en ellos.
- `docker-update.sh` rechaza ejecutarse con `sudo`, igual que ya hacía
  `docker-up.sh`: con `sudo`, los datos acabarían siendo de `root`.
- `docker-update.sh` se reejecuta desde una copia en `/tmp`. Se actualiza a sí
  mismo: el `git pull` reemplaza el fichero que `sh` está leyendo y, con un
  tamaño distinto, las órdenes que quedaban por leer se descolocaban a mitad de
  la actualización.
- `docker-up.sh` etiqueta la imagen con la versión desde la primera
  instalación, no solo como `latest`. Sin eso, la primera actualización no
  tenía imagen anterior a la que volver si algo fallaba.
- `appuser` tiene directorio personal. `gosu` fija `HOME` leyendo
  `/etc/passwd`, y gunicorn 26 dejaba un `Control server error: Permission
  denied: '/home/appuser'` en cada arranque: un ERROR en el log que no lo era.
- El README anunciaba la 1.0.0 con el código en la 1.1.1. Puesto al día, con un
  test que ata el badge a `core/version.py` —como los que ya existían para
  `pyproject.toml`, `package.json` y este fichero— y una sección nueva para
  reinstalar desde cero.

[1.1.1]: https://github.com/FranciscoFdez05/PorfolioManager/releases/tag/v1.1.1

---

## [1.1.0] — 2026-08-26

Planes de inversión y aportación periódica: la ficha de cada activo deja de
contar solo lo que se tiene y pasa a recoger también lo que se piensa hacer con
ello, en dos pestañas nuevas junto a «Compras spot» y «Ventas».

**Esquema de base de datos:** sube a la versión 3. Se crean dos tablas nuevas
—`planes_inversion` y `dca_planes`— sin tocar ninguna fila existente. La copia
previa `data/backups/<portfolio>_pre-esquema-N-a-3_*.db` queda exenta de
rotación. Quien haya probado la versión de desarrollo anterior a este cambio
migra del esquema 2 al 3: ahí sí se pierden los planes que no colgaran de ningún
activo de la cartera, porque ya no habría dónde consultarlos.

### Añadido

- **Planes de inversión.** Pestaña nueva en la ficha del activo: precio de
  entrada, precio de salida y capital frente al precio actual, con el porcentaje
  que falta para llegar a cada uno, el recorrido del plan, las unidades y el
  beneficio estimados, y la posición del precio de hoy entre la entrada y el
  objetivo. Un plan de inversión **no es una operativa de trading**: es una
  compra a plazo, así que no tiene dirección corta ni stop loss.
- **Planes DCA.** Segunda pestaña nueva: importe por aporte, periodicidad
  (semanal, quincenal, mensual o trimestral), fechas de inicio y fin y número de
  aportes objetivo. De ahí se derivan los aportes ya vencidos, el siguiente, lo
  aportado hasta hoy, el total planificado y la equivalencia mensual, que es lo
  que permite comparar un plan semanal con uno trimestral y sumarlos.
- **Calendario de aportes.** Ficha con los doce próximos aportes de un plan DCA:
  fecha, importe, acumulado y unidades estimadas al precio del día.
- **Aviso de zona.** La tarjeta marca cuándo el precio entra en la zona de compra
  o alcanza el objetivo; en un DCA, cuándo supera el precio máximo fijado.
- **Resumen de la pestaña** con el capital planificado y el beneficio potencial
  del activo, en su propia moneda y sin conversiones que sumar.
- Todo plan cuelga de un activo de la cartera, de donde toma el precio que ya
  está en pantalla: no gasta ni una petición más de cotización, y borrar el
  activo se lleva sus planes.
- `/api/planes` y `/api/dca`, con 17 pruebas nuevas de rutas, 41 del cálculo del
  frontend y 18 del cableado de la pantalla contra la ficha real del activo.

[1.1.0]: https://github.com/FranciscoFdez05/PorfolioManager/releases/tag/v1.1.0

---

## [1.0.0] — 2026-08-25

Primera versión publicada. Consolida el traslado del cálculo del navegador al
servidor, que es lo que hace que las cifras sean reproducibles y auditables.

**Esquema de base de datos:** versión 1 (la primera numerada; una base anterior
se migra sola al abrirla).

### Añadido

- **Fiscalidad española.** Motor FIFO por lotes en el servidor (art. 37.2
  LIRPF), regla de los dos meses (art. 33.5.f), compensación de saldos negativos
  a cuatro años (art. 49.1.b) e informe de la renta exportable a CSV y HTML.
- **Efecto divisa.** Cada operación guarda el tipo de cambio de su fecha, con
  caché histórica en la propia base. El resultado se desglosa entre efecto
  activo y efecto divisa en vez de mezclarlos en un solo número.
- **Valoración desde el servidor.** Un hilo guarda el histórico sin depender de
  que haya una pestaña abierta, con TWR encadenado, drawdown, volatilidad y
  comparación contra índices.
- **Multi-portfolio**, con backup, restauración e importación/exportación.
- **Alta rápida desde un Atajo de iOS** (`POST /api/movimiento`), autenticada
  por IP y firma HMAC.
- **`GET /api/health`**: comprueba la base activa de verdad y devuelve 503 si
  falla. Es lo que usa el healthcheck del contenedor.
- **`./docker-update.sh`**: actualiza comprobando salud y revierte solo si el
  arranque no responde.

### Seguridad

- CSP con nonce y `script-src` cerrado a `'self'`: Chart.js se sirve desde
  `js/vendor/` y la aplicación no depende de ningún CDN.
- Protección CSRF por doble cookie, límite de escrituras por IP y tope de cuerpo
  separado para importaciones.
- Claves de API cifradas en reposo (Fernet derivado de `SECRET_KEY`); las que
  vengan en texto plano se convierten solas al arrancar.
- Todo el contenido estático pasa por un único manejador con lista blanca de
  extensiones: `.env`, `data/`, `API/` y el código fuente no se sirven.

### Corregido

- **Importes cien veces mayores en el frontend.** `parseEuroNumber` descartaba
  todos los puntos, así que un importe en formato canónico (`1234.56`) se leía
  como `123456`. Los dos parsers del navegador usan ya el mismo criterio.
- **Conversión de importes unificada.** Había cinco implementaciones con cinco
  criterios; dos devolvían cero para el formato español en el que el propio
  esquema guarda los importes. Ahora hay una (`core/dinero.py`) y el cálculo es
  `Decimal` de principio a fin, con `float` solo al serializar.
- **Precios sin divisa en el mapa de calor:** un activo en dólares se veía igual
  que uno en euros.
- **Colisión de nombre entre módulos**: `getOperationStablecoinSymbol` estaba
  definida en dos ficheros con criterios distintos.

### Infraestructura

- CI con pruebas en Python 3.11–3.13, ESLint, Prettier, auditoría de
  dependencias y construcción de la imagen.
- 795 pruebas de Python y 83 del frontend. Umbral de cobertura del 90 % para los
  módulos de cálculo, aparte del global.
- Esquema versionado con `PRAGMA user_version` y copia previa a cada migración.

[1.0.0]: https://github.com/FranciscoFdez05/PorfolioManager/releases/tag/v1.0.0
