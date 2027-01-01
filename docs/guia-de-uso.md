# Guía de uso

Cómo se usa cada parte de la aplicación. La instalación y la configuración del servidor están en el [README](../README.md) y en [DOCUMENTACION.md](../DOCUMENTACION.md).

## Índice

- [Primeros pasos](#primeros-pasos)
- [Módulos del menú](#módulos-del-menú)
- [Ventas sin existencias en la Cartera](#ventas-sin-existencias-en-la-cartera)
- [Gráfico de un activo](#gráfico-de-un-activo)
- [Mercado de un activo](#mercado-de-un-activo)
- [Estacionales de la cartera](#estacionales-de-la-cartera)
- [Mi dinero](#mi-dinero)
- [Cripto: wallets enlazadas](#cripto-wallets-enlazadas)
  - [Enlazar una wallet](#enlazar-una-wallet)
  - [Seguimientos](#seguimientos)
  - [Detalle de un seguimiento](#detalle-de-un-seguimiento)
  - [Wallets ajenas y carteras conocidas](#wallets-ajenas-y-carteras-conocidas)
  - [Avisos por Telegram](#avisos-por-telegram)
  - [Libreta de direcciones](#libreta-de-direcciones)
  - [Movimientos entre wallets propias](#movimientos-entre-wallets-propias)
  - [Filas importadas y comisiones](#filas-importadas-y-comisiones)
  - [Tokens: verificados e imitaciones](#tokens-verificados-e-imitaciones)
  - [Precio de tokens y Watchlist](#precio-de-tokens-y-watchlist)
  - [Copias de seguridad](#copias-de-seguridad-de-las-wallets)
  - [Límites y avisos de la tarjeta](#límites-y-avisos-de-la-tarjeta)
  - [Dónde se guarda cada cosa](#dónde-se-guarda-cada-cosa)
  - [Configuración (`[wallets]`)](#configuración-wallets)

---

## Primeros pasos

1. **Crea la cuenta.** En el primer arranque `docker-setup` pregunta cómo: **1** desde la web, **2** desde la terminal, **3** cerrar (si te equivocas, vuelve a preguntar). Con la opción web imprime la dirección de `/setup` y un código de un solo uso, que también queda en `data/tmp/alta-inicial.txt` y en el log del contenedor, para que nadie más de la red se quede con la cuenta antes que tú.
2. **Entra** en `http://localhost:5080` con esas credenciales.
3. **Añade activos y operaciones.** Sin claves de API, los precios se introducen a mano.
4. **Cotizaciones automáticas (opcional):** claves de Finnhub, EODHD o Alpha Vantage en **Ajustes › API**.
5. **HTTPS:** actívalo en **Ajustes › Seguridad › HTTPS** si entras desde otros dispositivos.
6. **Telegram (opcional):** en **Ajustes › Conexiones › Telegram**, para avisos y comandos como `/estado`, `/cartera` o `/backup`.
7. **Verificación en dos pasos:** con Telegram funcionando, en **Ajustes › Cuenta**. Cada inicio de sesión pide un código que manda el bot; una frase de recuperación de 6, 12 o 24 palabras te deja entrar si pierdes Telegram.

## Módulos del menú

**Ajustes › Módulos** elige qué módulos salen en el menú y cuál se abre al iniciar (columna **Principal**, guardada por portfolio).

- El módulo principal no se puede ocultar hasta elegir otro.
- La barra de métricas superior tiene su propio interruptor en la misma pantalla.

## Ventas sin existencias en la Cartera

Si una venta, un envío o una comisión pide más participaciones de las que había en esa fecha, la Cartera lo marca con un círculo rojo con **«!»**, el mismo de Ventas: junto a la etiqueta **Cantidad** en la ficha del activo y junto al nombre en la **Vista general**. Al pasar el cursor se ve la fecha de la primera y cuántas participaciones faltan.

- La cantidad no cambia: solo se descuenta lo que había disponible.
- En **Ventas** esas mismas ventas salen con incidencia.
- Suele deberse a una compra que falta o a una cantidad vendida mal escrita. Al corregirla, el aviso desaparece.

## Gráfico de un activo

La propia pestaña **Gráfico ▾** es un desplegable: al pulsarla se abre el menú que elige qué se ve: **Compras / ventas** (lo descrito abajo), **Comparativa anual** (barras con la rentabilidad del precio en cada año natural), **Comparativa índices** (el precio del activo frente a S&P 500, Nasdaq 100 y los demás índices que actives, en % desde el inicio del rango o de las fechas elegidas; el índice va en su divisa de cotización) y **Estacionales** (una línea por año sobre un eje de enero a diciembre, en % desde el cierre del año anterior, con el año en curso resaltado; al pasar el ratón ves, para cada año, el % y el precio de ese día). En **Estacionales** hay un botón por cada año con datos: pulsa los que quieras ver, sueltos y en cualquier combinación. Por defecto salen los cinco más recientes, y la elección se recuerda para todos los activos (si un activo no tiene ninguno de los años elegidos, vuelve a los cinco más recientes). El selector **Lineal / Log** cambia la escala del eje: en **Log** una subida del 100 % y una caída del 50 % ocupan lo mismo, así que un año extremo (+1000 %) ya no aplasta a los demás contra el 0. Los precios salen de las velas diarias de TradingView del activo, en su divisa de cotización y con todo el histórico que da el feed (unos 13 años en cripto y 20 en bolsa); sin ticker de TradingView usa el histórico propio en euros, que empieza en la primera compra. Los botones **Gráfico** y **Tabla** alternan entre las líneas y la tabla de rendimiento mensual por años (cada mes sobre el cierre del anterior, la columna **Año** sobre el cierre del año anterior y una fila final con cuántos años subió y cayó cada mes), sacada de las velas mensuales de TradingView; la vista elegida se recuerda.

En la ficha lateral, el bloque **Estacionales** abre al pulsarlo un popup grande con el mismo gráfico de años (con todo el histórico y los mismos botones por año, cuya elección comparte con la pestaña) y la tabla mensual, con **Gráfico** y **Tabla** para alternar; el botón **Tabla** del bloque lo abre directamente en la tabla.

En **Compras / ventas** hay dos vistas:

| Vista | Qué enseña | Unidades |
| --- | --- | --- |
| **Precio** | Precio por participación | Euros o % de variación del periodo |
| **Mi posición** | Ganancia o pérdida de lo que sigue en cartera | Euros o % sobre su coste |

- Puntos **verdes** = compras, **rojos** = ventas. Al pasar el cursor se ven la fecha, el valor y el detalle de cada operación: cantidad y precio, lo invertido (o lo vendido) en euros y su **peso en la cartera**, que es ese importe sobre el valor total de la cartera de hoy, sea cual sea el rango o las fechas del gráfico.
- Puntos **ámbar** = dividendos cobrados de ese activo, sacados de la ventana **Dividendos** (los que tienen día y fecha ya pasada). Van sobre la línea y enseñan lo cobrado, las acciones, el importe por acción y los impuestos. Si coincide con una compra, como al reinvertirlo, se ve como un anillo alrededor de ella. En el calendario de fechas, esos días llevan un punto ámbar arriba.
- Con la cotización de TradingView, el eje de fechas se salta el tiempo en que el mercado está cerrado (noches, fines de semana y festivos): la línea y las velas van seguidas, sin huecos ni tramos rectos. Vale también para **Comparativa índices**.
- Pulsa un punto para **fijar** su detalle: se queda en pantalla aunque muevas el cursor, sigue a su punto al desplazar o estirar el gráfico y puedes fijar varios a la vez. Vuelve a pulsar el punto para soltarlo, o pulsa **Ocultar detalles** (arriba a la derecha, a la izquierda de **Centrar** si está) para quitarlos todos.
- En **Precio**, cada punto sale al precio de su operación y, como las operaciones no tienen hora, en el momento de ese día cuyo precio guardado más se le acerca.
- **Línea / Velas** (dos botones con icono; al pasar el cursor sale su nombre): en **Precio** el gráfico puede pintarse como línea o como velas japonesas (verde si cerró por encima de la apertura, roja si por debajo; al pasar el cursor se ven apertura, máximo, mínimo y cierre). La elección se recuerda. Solo aparece cuando el precio sale de las velas de TradingView del activo; en **Mi posición** o con el histórico propio se ve siempre la línea.
- Rangos: **1 D**, **7 D**, **30 D**, **YTD** (desde el 1 de enero), **1 A** y **Todo**. El eje de tiempo se ajusta al tramo con datos.
- El botón de ampliar (el último de los controles) pone el gráfico a casi toda la ventana, con los mismos controles. Se cierra con el mismo botón, con **Escape** o pulsando fuera.
- Escala del eje de precios, como en TradingView (vale para todos los gráficos de línea de la aplicación): arrastra el eje vertical hacia arriba para estirar la línea o hacia abajo para comprimirla; arrastra el eje de fechas hacia la izquierda para ver menos meses o hacia la derecha para ver más (el final queda fijo); arrastra dentro del gráfico con el ratón para desplazarte arriba, abajo y a los lados. Doble clic en un eje lo devuelve a la escala automática; el botón **Centrar** (arriba a la derecha, sale en cuanto mueves el gráfico) y el botón **AUTO** de la esquina devuelven los dos. El botón **LOG** alterna entre escala lineal y logarítmica y se recuerda por gráfico; solo aparece cuando todos los valores son positivos (no en las vistas en % ni de ganancia o pérdida).

Limitaciones:

- Los datos salen solo de las valoraciones que guarda la propia aplicación (`asset_snapshots`), sin llamar a proveedores externos. El gráfico empieza en la primera valoración guardada y los importes van en euros.
- Las operaciones anteriores a esa valoración no tienen punto; la nota del gráfico dice cuántas quedan fuera.
- El precio se reconstruye a partir del valor y el coste de la posición, así que queda en blanco donde el coste guardado no coincide con ninguna posición que haya tenido el activo.

## Mercado de un activo

La pestaña **Mercado** de la ficha enseña cómo está el activo, no tu posición. Los datos se piden al abrirla y se guardan unos minutos.

| Tipo de activo | Qué enseña |
| --- | --- |
| **Cripto** | Capitalización, volumen de 24 h, volumen / capitalización, FDV, suministro en circulación, total y máximo, y categorías. Derivados: precio de marca y base frente al índice, tasa de financiación, interés abierto y volumen de futuros del perpetuo USDT de Binance |
| **Acciones, ETF, índices y materias primas** | Capitalización (o patrimonio del fondo), acciones en circulación, volumen y volumen medio, mercado donde cotiza, sector, industria y fundamentales (márgenes, flujo de caja, EV / EBITDA, próximos resultados) |
| **Todos** | Rendimiento por periodo, rango de 52 semanas y volatilidad, y tendencia técnica (valoración global, medias móviles, osciladores, RSI y distancia a las medias de 50 y 200) |

- Las cifras salen del scanner de TradingView y, para los derivados, de la API pública de futuros de Binance. Ninguna necesita clave.
- Hace falta que el activo tenga un ticker de TradingView con mercado (`MERCADO:TICKER`); se asigna en **Editar activo**. Si no lo tiene, la pestaña lo avisa.
- Lo que un proveedor no publica se muestra como «—» o se omite: nada se estima. Si Binance no tiene un perpetuo USDT de esa moneda (o bloquea tu región), el bloque de derivados lo dice.
- La capitalización y el volumen de una cripto son de la moneda, en dólares, no del par concreto en el que cotiza tu activo.

## Estacionales de la cartera

**Planificación › Estacionales** enseña cuánto ha ganado o perdido tu dinero cada año y cada mes, con lo que tenías de verdad en cada momento: si compraste en marzo, ese año cuenta desde marzo y con lo que tenías; los activos que ya vendiste cuentan en los años en que los tuviste. Va con el módulo Planes.

- **Todo / Cripto / Acciones / ETFs / Comoditis…**: botones por tipo de activo (salen los tipos que tienes). Con todo elegido, pulsar un tipo deja solo ese tipo; pulsar otro lo añade y pulsar uno ya elegido lo quita. Un tipo con solo algunos activos elegidos se ve con borde discontinuo.
- **Activos**: desplegable con casillas agrupadas por tipo para elegir uno, varios o todos (con **Todos** y **Ninguno**). Los vendidos llevan la marca «vendido». La elección se recuerda.
- **Euros / %**: en euros, lo ganado o perdido; en %, la rentabilidad de tu dinero, que encadena la de cada día sobre lo que tenías invertido, así que no pesa cuánto metiste o sacaste. **Lineal / Log** (solo en %) cambia la escala del gráfico.
- **Cifras de arriba**: desde el principio (desde la primera compra), año en curso, media de los años cerrados (sin el año en curso), cuántos acabaron al alza y el mejor y el peor mes de media.
- **Bloques plegables**: pulsa el título de **Resultado acumulado de cada año**, **Resultado mensual por años** o **Comparativa por activo** para cerrarlo o abrirlo; se recuerda cómo lo dejaste.
- **Gráfico**: una línea por año con lo acumulado desde el 1 de enero; el primer año empieza el día de tu primera compra y salen todos los años en que tuviste activos. Los años se eligen en el desplegable **Años** (cerrado por defecto): al abrirlo muestra un botón por año con su resultado, en una caja que crece según los años que tengas. Por defecto se ven todos. Un año con `*` es uno en que empezaste a invertir después de la primera semana de enero.
- **Tabla**: el resultado de cada mes y de cada año, con una fila **Media** y otra con cuántos años subió y cayó cada mes. Un mes en que no tenías nada invertido sale con «—».
- **Comparativa por activo**: una fila para lo elegido y una por activo, en el mismo orden que la Vista inversiones, con su valor hoy, el resultado de cada año y el total, para ver qué ha ido mejor.
- Cada día cuenta lo que tenías el día anterior por lo que se movió el precio, más lo que ganaste o perdiste al comprar o vender por encima o por debajo del cierre de ese día. Comprar o vender no es ganancia. Los precios son los del gráfico de la ficha (velas diarias de TradingView en euros o, sin ticker, el histórico propio). No incluye comisiones ni dividendos, así que el total puede diferir unos euros del rendimiento de la ficha.

## Mi dinero

### Métricas

Las métricas de gastos e ingresos sin las del resto de la cartera: KPIs, gráficos por mes y por tipo (con el total en el centro del anillo), comparativa mensual y saldo del mes. Las barras por mes de **Gastos** e **Ingresos** van apiladas por tipo (en Ingresos, cada recurrente y cada tipo de movimiento), como el gráfico mensual de dividendos: al pasar por un mes se ve lo que aporta cada tipo con su porcentaje, la leyenda de arriba oculta o muestra tipos y pulsar un bloque abre sus movimientos de ese mes. Pulsar una porción de los anillos de **Gastos** o **Ingresos** abre la tabla con los movimientos de esa categoría, con buscador y total, y encima el reparto por concepto (importe, porcentaje y número de movimientos de cada uno; los diez mayores y el resto sumado); pulsar un concepto filtra la tabla por él. La leyenda del anillo de **Gastos** muestra, junto al porcentaje, las veces que se ha apuntado cada tipo, y su desplegable cambia **Todos los tipos** por **<tipo> por concepto** para repartir ese tipo por concepto (pulsar una porción abre la tabla filtrada por ese concepto); la elección se recuerda. Debajo, **Conceptos recurrentes por tipo** es un anillo doble: dentro los tipos y fuera sus conceptos que se repiten al menos dos veces, en tonos del color del tipo (las mensualidades no entran, y el mismo concepto en dos tipos cuenta aparte). Cada tipo muestra sus cinco conceptos más repetidos y el resto sumado; la leyenda los agrupa por tipo con su porcentaje y sus veces. Se reparte por **Importe** o por **Veces**, con el año y el mes elegidos arriba; pulsar un tipo o un concepto abre sus gastos. El selector **Simple / Avanzado** deja solo los tipos o muestra también sus conceptos, y la elección se recuerda. Al apuntar un gasto, el campo **Concepto** despliega los conceptos usados en el tipo elegido con las veces de cada uno, filtrados por lo que se escribe, y debajo quedan a la vista los más usados: elegirlos en vez de reescribirlos hace que el reparto los agrupe. La página **Métricas** de la barra principal sigue mostrándolo todo, con el filtro **Gastos & Ingresos**.

### Cuentas

Una tarjeta por cuenta con su tipo, su saldo y una miniatura del saldo en lo que va de año; a la derecha, el reparto del dinero por cuenta y por tipo.

- **Icono de ampliar:** gráfica del saldo con rangos **1 mes**, **3 meses**, **6 meses**, **1 año**, **YTD** y **Todo**.
- **Pulsar la tarjeta:** ventana de la cuenta con estas pestañas:
  - **Resumen**: lo que entró y salió en el periodo elegido, separado por vía (ingresos, transferencias, intereses y dividendos / gastos, transferencias, comisiones), la gráfica del saldo y el desglose del saldo: saldo al empezar el periodo, cada vía y saldo al final.
  - **Paso a paso** (también en el menú ··· de la tarjeta, **Seguir paso a paso**): el saldo movimiento a movimiento, del más antiguo al más reciente, por mes o por año. Arriba, con cuánto empezó el periodo, qué entró, qué salió y cómo acabó; debajo, cada paso en verde (suma) o rojo (resta) con una barra que dibuja el tramo que recorre el saldo y lo que queda. La escala de las barras se ajusta al periodo elegido. Marca el día del reinicio y separa lo que aún no ha llegado. Pulsar un paso abre su detalle.
  - **Movimientos**: todo lo que mueve la cuenta mezclado (ingresos, gastos, mensualidades, recurrentes, transferencias, comisiones, intereses y dividendos), con buscador, filtros por entrada/salida, año (o **Todos**, para ver toda la historia) y mes, y la columna **Saldo** con el saldo de la cuenta justo después de cada movimiento.
  - **Ingresos y gastos**: lo mismo sin transferencias ni comisiones.

  En las tres tablas (también en Transferencias), pulsar una fila abre su detalle: fecha y día en que cuenta, concepto, categoría o cuenta de origen y destino, importe, comisión (en un fraccionado, tu parte y la de otros), saldo de la cuenta antes y después, estado y nota, con un botón para editar la transferencia o ir a la página donde está apuntado.

  - **Transferencias**: las de la cuenta, con su saldo tras cada una; se crean, editan y borran desde ahí.
  - **Gráficos**: el saldo y las entradas y salidas de cada mes.

  Lo que todavía no ha llegado su día sale como **Pendiente**: no cuenta en el saldo actual ni en los totales, y su columna Saldo es el saldo previsto. Los datos van en `GET /api/cuentas/<id>/movimientos`.

**Reiniciar cuentas** (menú ··· de Cuentas): si empezaste a usar las cuentas después que Gastos e Ingresos, elige un día y escribe lo que tenía de verdad cada cuenta al terminarlo (cada casilla trae el saldo calculado a esa fecha; las cuentas sin marcar no se tocan, y en las marcadas hay que escribir algo: 0 si estaba vacía). El saldo parte de ahí y solo lo cambia lo posterior. Solo cambia el saldo. No se borra nada ni se tocan los gastos, los ingresos o el ahorro del año, y las entradas, salidas, comisiones, intereses y dividendos de cada cuenta siguen contando toda la historia. Los intereses de la cuenta remunerada y los dividendos de ese día o anteriores constan como ingresados, pero no se suman al saldo que escribes (un interés apuntado solo con mes y año cuenta como del día 1). Los saldos de los meses anteriores (gráficas, desglose, Cuenta de ahorro y Métricas) se calculan hacia atrás desde el que escribes. En la ventana de la cuenta esos movimientos salen como **Antes del inicio**, sin saldo propio. Cada cuenta tiene también su **Contar desde** en Editar cuenta; al vaciarlo sin tocar el saldo inicial, este se recalcula para que la historia entera dé el mismo saldo de hoy. Ruta: `POST /api/cuentas/reiniciar` con `{"fecha": "dd-mm-aaaa", "saldos": {"<id>": "1.234,56"}}`.

El saldo y el histórico (`GET /api/cuentas/historico`) cuentan cada apunte desde su día, nunca antes:

| Apunte | Día en que cuenta |
| --- | --- |
| Gastos, ingresos y transferencias | El de su fecha (si no cae en el mes de la fila, el día 1 de ese mes) |
| Mensualidades e ingresos recurrentes | Su día de cobro (el de ese mes si tiene excepción; un 31 en un mes más corto es el último día), o el día 1 si no tienen |
| Intereses y dividendos | El de su fecha, o el día 1 si solo tienen mes |

### Movimientos

Todas las transferencias entre cuentas, con filtros por año y por cuenta, búsqueda, el total y las comisiones del periodo y una tarjeta por cuenta con lo que entró y salió. Se crean, editan y borran con las mismas ventanas que en Cuentas.

### Cuenta remunerada

Lo que gana cada cuenta remunerada sin ser una aportación tuya (intereses y dividendos cobrados en ella), con el acumulado del año y la lista de movimientos. Es de solo lectura: los intereses se apuntan en **Bolsa e Inversión › Cuenta Remunerada** y los dividendos en su ventana.

### Hipotecas

Una ventana por hipoteca elegida en el desplegable, con su cuadro de amortización (sistema francés) y sus métricas. **Añadir hipoteca** pide nombre, capital, fecha de inicio, plazo en meses y tipo:

- **Plazo fijo:** un TIN que no cambia.
- **Plazo variable:** un tipo inicial (hasta la primera revisión), el diferencial y la revisión (anual o semestral). El Euríbor lo introduces tú en **Revisiones de Euríbor**; en cada revisión la cuota se recalcula sobre el capital pendiente y los meses que quedan, con el último Euríbor con fecha igual o anterior al inicio del periodo más el diferencial. Los periodos futuros sin Euríbor propio arrastran el último conocido, así que son una proyección.

**Amortizaciones anticipadas** admite pagos parciales o totales, reduciendo el plazo (mantiene la cuota) o la cuota (mantiene el plazo). Las métricas son la cuota actual, el tipo vigente, el capital pendiente y amortizado, los intereses pagados, pendientes y totales, el coste total, las cuotas restantes y la fecha de fin, además de los intereses que ahorran las amortizaciones. Un recibo cuenta como pagado cuando su fecha es hoy o anterior. Con varias hipotecas se suma la deuda y la cuota mensual. Los datos van en `GET`/`POST /api/hipotecas`.

Las hipotecas también piden **cuenta de cobro**, **día de cobro** y **categoría**, y cada cuota del cuadro (con las amortizaciones anticipadas y la proyección del Euríbor) se cobra como una mensualidad con la etiqueta **Hipoteca**. Al guardar una hipoteca se crean los años de Gastos que falten desde su primera cuota hasta el actual, y esos pagos descuentan de la cuenta elegida: si ya los apuntabas a mano como gastos, quita los apuntes para no contarlos dos veces.

#### Simular una amortización anticipada

El panel **Simular amortización anticipada** (bajo las amortizaciones) pregunta qué pasaría con un pago hipotético sin guardar nada: indica el importe y, si quieres, la fecha (hoy por defecto; no puede ser pasada ni superar el capital pendiente). Compara tres columnas: la hipoteca actual, reduciendo el plazo y reduciendo la cuota, con la cuota tras el pago, las cuotas restantes, la fecha de fin, los intereses pendientes, los intereses ahorrados y los meses ahorrados. Para aplicarla de verdad, añádela en **Amortizaciones anticipadas**.

### Vista patrimonio

El desplegable **Vista general** del menú tiene dos vistas: **Vista inversiones** (la tabla de activos) y **Vista patrimonio**, que resume el dinero: patrimonio neto, ingresos, gastos, balance y tasa de ahorro del mes y de lo que va de año (o de un año anterior, con el selector de año; el patrimonio y los próximos cobros y pagos son siempre los de hoy), gráficos circulares de gastos e ingresos (con un selector para ver un mes o todo el año, que también cambia las tarjetas, y con el número de apuntes de cada categoría u origen junto a su nombre), de lo que tienes y de lo que debes, la evolución mes a mes y los cobros y pagos de los próximos 30 días que tienen día puesto (los pagos, desde hoy; los cobros, desde mañana). Los totales siguen el mismo criterio que las tablas de Gastos e Ingresos: cuentan mensualidades e ingresos recurrentes, no los pagos fraccionados ni los meses futuros. Los botones abren un popup con los datos de cada ventana, con buscador y, en las que van por fechas, selector de periodo (Calendario y Desglose se ven completos). Al pulsar una porción de los gráficos de gastos o de ingresos, o su fila en la leyenda, el popup enseña solo los apuntes de esa categoría u origen; en los popups completos de Gastos e Ingresos también se puede entrar en cada una desde el círculo, y **← Volver** regresa a la anterior. Dentro de una categoría, el círculo une las formas de escribir el mismo concepto (mayúsculas, tildes, espacios, plurales, plazos como «1/3», erratas o un añadido único detrás) sin cambiar los apuntes. La tabla numera las filas y suma los importes al pie; al buscar, ambos cuentan solo lo que queda a la vista. El buscador no distingue tildes, enseña primero los conceptos que empiezan por lo escrito y admite erratas si no hay nada mejor. En el popup, pulsar **Otras** reparte en el círculo los conceptos que junta, con sus filas y su total, y **← Volver** deshace el paso; **Mostrar todas** da una porción a cada concepto y **Agrupar en Otras** vuelve a juntar los pequeños (la elección se recuerda). Es solo para consultar, y «Abrir ventana» lleva a donde se gestiona. El interruptor **Contar la inversión como gasto** decide qué se hace con las categorías marcadas como inversión en Ahorro: activado suman en los gastos, como en la ventana Gastos; desactivado salen aparte y no restan en el balance ni en la tasa de ahorro. En **Ajustes › Módulos** se puede ocultar cualquiera de las dos y elegir cuál se abre al iniciar.

El menú **···** abre el wrapped, gestiona las categorías y descarga los meses en CSV o el informe en PDF.

### Wrapped del año

En el menú **···** de **Vista inversiones** (inversiones) y en el de **Vista patrimonio**, **Gastos** e **Ingresos** (dinero). El de cada año aparece solo a partir del **20 de diciembre** y se queda para siempre: arriba hay un botón por cada año. Hasta el 31 sigue contando lo que pase.

- **Inversiones:** resultado del año, mejores y peores por rendimiento, la que más euros ganó y perdió, mejor y peor día y resultado de cada mes. Cuenta solo lo ganado o perdido **dentro del año**, así que no coincide con el rendimiento de la tabla, que es desde la compra. No incluye dividendos. Si el histórico empezó con el año en marcha, lo que ya tenías se mide desde el primer dato y se avisa.
- **Ingresos y gastos:** totales comparados con el año anterior, balance, tasa de ahorro, mejor y peor mes, mayor gasto y principales categorías y orígenes. Sigue el criterio de Vista patrimonio, también el interruptor de la inversión.

Al purgar el histórico de snapshots se guarda antes el wrapped de los años cerrados. Solo **borrar todo** el histórico los elimina.

### Patrimonio

**Mi dinero › Patrimonio** resume lo que tienes y lo que debes. **Lo que tengo** suma las inversiones (con el último precio conocido, sin refrescar cotizaciones), el saldo de cada cuenta y la renta fija y los bonos que aún no han vencido (capital más intereses netos). **Lo que debo** suma el capital pendiente de hipotecas y compras financiadas y lo que queda por pagar de los microcréditos. Una cuenta en descubierto resta de lo que tienes. Si una deuda no se puede calcular, queda fuera del total y la página lo avisa. Todavía no hay gráfico de evolución. Los datos van en `GET /api/patrimonio`.

### Calendario: vencimientos

El filtro **Vencimientos** del calendario muestra el día en que vence cada renta fija o bono, con el capital más los intereses netos. No cuenta en el balance, porque es capital que vuelve y no un ingreso. Las cuotas de hipotecas, compras financiadas y microcréditos salen en **Mensualidades**.

### Ingresos pasivos en Dividendos

Bajo las tarjetas de la ventana **Dividendos** hay un resumen de los últimos 12 meses: lo cobrado, la media mensual y la rentabilidad sobre coste, global y por activo (cobrado en 12 meses entre lo invertido). El dividendo se asocia al activo por nombre: si el activo se vendió, sale sin rentabilidad; si se renombra, sus dividendos pasan al nombre nuevo. La proyección a 12 meses es lo cobrado en el último año, no una previsión. Los datos van en `GET /api/dividendos/resumen`.

En **Métricas › Dividendos**, el selector **Dinero / Rendimiento** ordena las barras por lo cobrado o por lo que rinde cada activo: lo cobrado en el año elegido (o en total) entre lo que tienes invertido ahora en él. Los activos sin posición no tienen rendimiento y se listan debajo. El anillo reparte siempre el dinero cobrado, y la elección se recuerda.

### Dividendos reinvertidos

Al apuntar un cobro, marca **Reinvertir automáticamente** e indica las participaciones compradas y el precio de compra (en la divisa del activo). El dividendo guarda esos datos y la ficha del activo muestra una compra marcada **Reinvertido**, con la fecha del cobro, que cuenta en la posición y en el cálculo FIFO de las ventas como cualquier otra compra.

- La compra se edita o se borra desde el dividendo, no desde la ficha: se vuelve a generar cada vez que se guarda cualquiera de las dos, así que una pestaña con la ficha antigua no la duplica ni la pierde.
- Hace falta la fecha completa (dd-mm-aaaa) y que el instrumento sea un activo existente; si el nombre no coincide con ningún activo no se genera compra.
- Si cambias la divisa del activo, el precio de la reinversión se convierte con el mismo tipo que el resto de compras.
- Desmarcar la casilla o borrar el dividendo quita la compra.
- **No suma a la cuenta**: un dividendo reinvertido no entra en el saldo ni en lo que rinde la cuenta que cobra los dividendos, porque no llega a ella.
- En **Métricas › Dividendos reinvertidos** (debajo de «Dividendos por mes») hay el total reinvertido, las participaciones compradas, el número de reinversiones y el porcentaje de tus dividendos que reinviertes, con el histórico por año (y las participaciones acumuladas), el resumen por instrumento y la lista de reinversiones. Siguen contando también en los totales de dividendos del resto de Métricas, porque se cobraron.

### Fusiones y canjes de valores

Cuando una empresa absorbe a otra y te cambia sus acciones por las suyas, apúntalo desde la ficha de cualquiera de los dos activos: botón **···** › **Registrar fusión o canje**. Crea antes el activo que recibes, si no existe. Desde la ficha del activo con acciones (Tesla) sale elegido como entregado; desde la del activo sin acciones (SpaceX), como recibido.

- **Títulos entregados** y **títulos recibidos (enteros)**: la ecuación de canje aplicada a tu posición.
- **Picos**: la fracción de acción que el bróker te paga en efectivo, con lo que cobraste por ella.
- **Compensación complementaria en dinero**: el efectivo que acompaña al canje, si lo hay.
- **Valor de mercado de los títulos recibidos**: obligatorio en el régimen general.
- **Moneda** y **tipo de cambio**: los importes se anotan como los liquida el bróker. Si no van en euros, indica el tipo del día del canje.

Elige el **régimen fiscal**:

- **Especial (neutral)**: el canje no tributa. Cada lote de las acciones entregadas pasa al activo recibido con su coste y su **fecha de adquisición original**, así que una venta posterior consume primero los más antiguos. La compensación en dinero rebaja ese coste y los picos se declaran como una venta.
- **General (permuta)**: se declara la ganancia o la pérdida de las acciones entregadas al valor de mercado de lo recibido, y las nuevas se adquieren por ese valor con la fecha del canje.

Que una fusión entre sociedades de fuera de la UE pueda acogerse al régimen especial depende de la doctrina de la DGT para esa operación: compruébalo con la documentación del canje. **Previsualizar** enseña los lotes que recibirás y lo que se declara, sin guardar nada. Los canjes del ejercicio salen debajo del resumen de Ventas y en el informe anual (CSV e imprimible), con el detalle de los lotes traspasados.

### Exportar a CSV

**Ajustes › Datos › Exportar a CSV** descarga gastos e ingresos (de un año), dividendos, operaciones y cuentas con sus saldos. El fichero usa «;» como separador y coma decimal, y se abre en Excel con los acentos bien. El texto que empieza como una fórmula se neutraliza. Ruta: `GET /api/exportar/<módulo>.csv` (con `?anio=` en gastos e ingresos).

### Compras financiadas

Una tabla con cada compra a plazos: precio, entrada, cuota, cuotas pagadas y totales, TIN (o «Sin intereses»), fechas de inicio y fin, tiempo restante, lo que queda por pagar y una barra de progreso. Las compras liquidadas se ocultan salvo con **Mostrar liquidadas**. Arriba, las compras activas, la cuota mensual conjunta y lo pendiente. Se financia `precio - entrada` con cuotas mensuales iguales (hasta 240); con TIN 0 es un reparto lineal. Los datos van en `GET`/`POST /api/financiaciones`.

Cada compra pide además la **cuenta de cobro**, un **día de cobro** (vacío = el día de la fecha de inicio) y una **categoría**. Cada cuota se cobra como una mensualidad con la etiqueta **Financiada**: descuenta cada mes de su cuenta y suma en Métricas, el calendario y los saldos. Esas filas las genera el servidor al guardar la compra o un año; en Mensualidades no se editan (el menú lleva de vuelta a esta ventana) y se crean los años que falten hasta el actual. La entrada no se registra como mensualidad: anótala como un gasto el día de la compra. Pulsa una compra para ver su detalle: coste total, intereses, lo ya pagado y el calendario de cuotas con la próxima marcada. **Añadir pago anticipado** acorta el plazo o baja la cuota, y el pago se suma al cobro de ese mes. Encima de la tabla, **Próximos cobros** lista lo que se carga en los próximos 45 días.

### Microcréditos

Una tabla con cada microcrédito: importe, coste, TAE equivalente, vencimiento, estado (**Activo**, **Vencido** o **Devuelto**), lo pendiente y una barra de progreso. Los devueltos se ocultan salvo con **Mostrar devueltos**. Arriba, los activos, lo pendiente, el próximo vencimiento, los vencidos sin devolver y el coste total; debajo, **Próximos vencimientos** lista lo que vence en los próximos 45 días o ya venció. Los datos van en `GET`/`POST /api/microcreditos`.

Cada microcrédito tiene una de dos modalidades:

- **Pago único:** se devuelve de una vez, en la fecha de vencimiento, el importe más una **comisión** fija. La TAE equivalente es `(1 + comisión / importe) ^ (365 / días) - 1`, y en plazos cortos sale muy alta: es lo que conviene ver al comparar. Pasa a **Vencido** si llega la fecha sin marcarlo como devuelto; **Marcar devuelto** lo cierra con la fecha de hoy.
- **En cuotas mensuales:** hasta 60 cuotas iguales a un TIN fijo (0 = sin intereses). La TAE es la del TIN capitalizado mensualmente. Pulsa el microcrédito para ver el calendario de cuotas con la próxima marcada.

Cada pago se cobra como una mensualidad, igual que las compras financiadas: pide **cuenta de cobro**, **día de cobro** (en cuotas; vacío = el de la concesión) y **categoría**. El pago único cae el día del vencimiento, o el de la devolución si ya lo marcaste como devuelto con su fecha. Sale en **Gastos** con la etiqueta **Microcrédito** y resta de su cuenta; se gestiona solo desde esta ventana.

### Pagos de deudas en Ahorro

**Ahorro** incluye una tarjeta **Pagos de deudas** que desglosa, para el mes o el año elegido, lo que sale en hipotecas, compras financiadas y microcréditos y qué parte del gasto suponen. Ya está dentro del gasto (son mensualidades generadas): la tarjeta solo lo separa.

## Cripto: wallets enlazadas

Importa los movimientos de tus wallets leyendo la blockchain y vigila wallets ajenas. Requisitos:

- Una `SECRET_KEY` aleatoria de al menos 32 caracteres (sin ella no se pueden enlazar wallets propias).
- **Nunca pegues una clave privada ni una frase semilla.** La aplicación las rechaza.

### Enlazar una wallet

1. Abre **Cripto › Transacciones › ··· › Wallets enlazadas**.
2. Pega lo que quieras enlazar (el formato se detecta solo):
   - una dirección pública;
   - en Bitcoin, una xpub/ypub/zpub;
   - en Bitcoin, Ethereum y BNB, una clave pública.
3. Pulsa **Sincronizar**.

Otras formas:

- **Sincronizar** en el mismo menú **···** sincroniza todas tus wallets propias a la vez.
- Desde un activo cripto, en **Nuevo activo** o **Editar activo**: una o varias direcciones o claves públicas quedan enlazadas como propias, asociadas a ese activo y agrupadas en un seguimiento con su nombre. Si una línea no vale, no se crea nada.

En la tabla de Transacciones, origen y destino salen como direcciones abreviadas con el nombre de la wallet al pasar el ratón; si un movimiento antiguo podría ser de varias de tus wallets, se deja el nombre. Los movimientos se importan con el nombre de su seguimiento.

### Seguimientos

**Cripto › Seguimiento** agrupa las wallets enlazadas. Un seguimiento puede reunir varias direcciones, xpub o claves públicas, aunque sean de redes distintas (las cuentas de un Ledger, o todas las wallets de una persona a la que sigues). Su tarjeta enseña el saldo conjunto, el valor en euros y los últimos movimientos.

- Las wallets de un seguimiento son **todas tuyas o todas ajenas**.
- **Añadir wallet** en la tarjeta, o elegir un seguimiento existente al enlazar, para sumar más.
- **Editar**: renombra el seguimiento, cambia el nombre o la cripto de cada wallet, quita wallets y añade direcciones o claves públicas nuevas de una vez. La red y la dirección de una wallet ya enlazada no se cambian: se quita y se añade la nueva.
- **Dejar de seguir** (**Desenlazar todas** en los propios), en el detalle, desenlaza todas sus wallets a la vez; lo ya importado se queda.
- Una clave pública de Bitcoin cuenta también sus salidas P2PK (monedas pagadas a la clave a pelo, como los 50 BTC de recompensa de los primeros bloques), leídas de Esplora por el hash del script.
- Mientras se leen wallets (actualizar una, un seguimiento o todas, sincronizar, historial, UTXOs o tokens), una barra abajo a la derecha enseña cuántas faltan, cuál se lee y cuánto queda más o menos.

### Detalle de un seguimiento

Al pulsar un seguimiento se abre su detalle:

- Cada wallet con sus avisos y sus acciones, y los totales.
- **Historial** de todas las wallets juntas, de 100 en 100, con filtros y enlace al explorador de bloques.
- **Ver en gráfico**: dibuja los movimientos que enseña la tabla (mismo filtro y fechas) como el grafo de Cuentas. Una bolita por dirección (con el alias de su wallet o el apodo de la libreta) y una flecha por cada origen → destino, tan gruesa como lo movido, de una moneda o token cada vez. Las imitaciones se dejan fuera salvo con su filtro.
- **Visor de UTXOs** (wallets de Bitcoin, propias o ajenas): cada salida sin gastar es un bloque de un treemap, con el tamaño de su importe y el color de su antigüedad; las que siguen sin confirmar salen rayadas. Al pulsar una se ven su transacción, salida, dirección, altura de bloque y confirmaciones.
- **Visor de tokens** (wallets de Ethereum y BNB): lee bajo demanda, de la API elegida para esa red, el saldo actual de cada token ERC-20/BEP-20, con el estado de su contrato y la cripto, stablecoin activada o **ETF tokenizado** de Activos que le corresponde por símbolo, valorado en euros al precio de ese activo (aproximado en los ETF tokenizados; las imitaciones no tienen activo ni valor). Con Etherscan es una llamada por token, hasta `max_tokens_visor`.
- Botones **Sospechosos** y **Despierta** junto al interruptor de avisos de cada wallet: los encienden o apagan de un clic (y encienden los avisos de la wallet).
- Fila **Todas las wallets**: hace lo mismo con todas a la vez (avisos por Telegram, **Sospechosos**, **Despierta** y **Actualizar todas**) sin tocar el resto de ajustes de cada una.
- Flechas para pasar al seguimiento anterior o siguiente.

**Lecturas guardadas.** Lo que lee el detalle (historial, tokens y UTXOs) se guarda por wallet, cifrado con `SECRET_KEY`. Al volver a abrir un seguimiento se ve al momento con su fecha de carga mientras se buscan los movimientos nuevos, salvo que la última lectura en esa pestaña del navegador tenga menos de 2 minutos.

- Un fallo de la red conserva lo guardado.
- **Volver a leer** lo sustituye.
- Desenlazar una wallet lo borra.
- Sin una `SECRET_KEY` válida no se guarda nada.

### Wallets ajenas y carteras conocidas

Puedes seguir wallets de otros: solo se vigilan, no se importan ni suman a tu total, y se pueden seguir sin `SECRET_KEY`.

**Carteras conocidas…** (menú **⋯** junto a **Enlazar wallet**) busca en un catálogo de wallets públicas incluido en la aplicación, por nombre, alias, categoría o dirección. Incluye, entre otras:

- exchanges como Binance, Coinbase, Bitvavo, Kraken, OKX o Bybit en Bitcoin, Ethereum, BNB, Solana y XRP;
- la dirección del bloque génesis y las claves públicas de los primeros bloques de Satoshi;
- Vitalik Buterin, Donald Trump y World Liberty Financial;
- los fondos de Mt. Gox, del Gobierno de EE. UU. y de El Salvador;
- Tether, fondos y más.

Uso:

1. Marca qué direcciones seguir (una por red de entrada; las que ya sigues salen atenuadas).
2. **Seguir las marcadas** abre la ventana de enlazar con ellas como seguimiento ajeno, listo para enlazar.

El catálogo es `python/core/datos/carteras_conocidas.json`, copiado una vez de las listas de prueba de reservas de los exchanges, de eth-labels y de otras fuentes públicas (cada entrada dice de cuál sale). La aplicación nunca lo descarga. Desde la misma ventana puedes añadir entradas propias, editar cualquiera (tu versión sustituye a la de serie hasta que pulses **Restaurar**) u ocultarlas. `tools/comprobar_carteras_conocidas.py` lista las direcciones del catálogo vacías o ilegibles, para revisarlas a mano.

#### Las monedas de Satoshi

La ficha **Satoshi Nakamoto** lleva un bloque **Todas sus monedas** con el saldo real de Satoshi (~1,1 M BTC). Parte de una foto de las ~22.000 monedas que minó (bloques Patoshi) que siguen sin gastar, en `python/core/datos/satoshi_monedas.csv.gz`, que se regenera con `tools/generar_satoshi_monedas.py` (por Electrum, despacio a propósito para que los servidores públicos no bloqueen la IP).

- **Vigilar bloques nuevos**: el servidor baja cada bloque nuevo de Bitcoin (unos 144 al día, ~210 MB) del Esplora de `esplora_url`, mira si gasta alguna de esas monedas y la descuenta del saldo.
- **Avisos por Telegram**: avisa cuando eso pasa.
- **Revisar ahora**: revisa en el momento los bloques que falten.

### Avisos por Telegram

Elige cada cuánto se revisan las wallets en segundo plano (de 5 minutos a una vez al día; 15 por defecto) y activa los avisos wallet a wallet, si quieres solo a partir de una cantidad mínima. En **Ajustes › Conexiones › Telegram** tiene que estar activada también la categoría «Movimientos en las wallets».

El botón **Avisos Telegram**, al enlazar o en **Editar** (para todo el seguimiento), abre una ventana movible. Arriba hay perfiles de un clic:

| Perfil | Qué activa |
| --- | --- |
| **Todo** | Todos los movimientos |
| **Seguridad** | Envíos, movimientos sospechosos y aviso si la wallet despierta tras 90 días |
| **Solo grandes** | Movimientos de 1.000 € o más y wallets vaciadas |

Opciones de la ventana:

- **Qué movimientos avisan:** recibidas, enviadas, entre direcciones propias, tokens.
- **Mínimo** en moneda o en euros.
- **Despierta:** aviso cuando una wallet vuelve a moverse tras N días quieta.
- **Movimientos sospechosos**, que avisan aunque los filtros de arriba no dejen pasar el movimiento:
  - envío a una dirección que no está en la libreta ni en los movimientos leídos;
  - wallet que queda con el 10 % del saldo o menos tras un envío;
  - polvo de menos de 1 € o tokens de valor cero;
  - dirección que imita a una conocida (mismo principio y final: el truco del envenenamiento de direcciones);
  - 3 envíos o más entre dos revisiones;
  - **Tokens imitación**.
- En **Más opciones** (plegado):
  - aviso cuando el saldo baja o sube de un límite;
  - agrupar los avisos de cada revisión en un mensaje y máximo de mensajes por revisión;
  - horas de silencio (hora del servidor, `TZ`); lo que llega en ellas se manda junto al acabar.

Los avisos de tokens usan la misma decisión por contrato que el historial y la importación: un token de un contrato verificado dice «token verificado», y uno de un contrato marcado (o detectado) como imitación nunca avisa como movimiento normal, tampoco cuando vuelve a llegar más adelante. Solo avisa como sospechoso con **Tokens imitación** encendido o si viene de una dirección parecida.

### Libreta de direcciones

El botón **Direcciones** abre tu libreta: marca direcciones como tuyas o ajenas, ponles apodo y búscalas por apodo o por dirección.

- Cada fila es un resumen; al pulsarla despliega la dirección, los datos leídos, las alertas, los últimos movimientos y las acciones.
- **Saldo:** las de wallets enlazadas enseñan el último saldo leído (más los tokens ya leídos en el detalle) y su valor en euros. Las marcadas a mano leen el saldo de su moneda nativa al pulsar **Ver saldo** (no se guarda).
- Las enlazadas salen enmascaradas. **Ver completas** enseña las direcciones completas tras pedir la contraseña de acceso a la web; se vuelven a ocultar con **Ocultar** o al cerrar la ventana.

Acciones:

| Acción | Qué hace |
| --- | --- |
| **Vincular a seguimiento** | Convierte una dirección marcada como tuya en wallet de un seguimiento, nuevo o existente: desde entonces se vigila, el saldo de su moneda suma al total y entra en la Watchlist y en **Sincronizar** |
| **Cambiar de seguimiento** | Pasa una dirección enlazada a otro seguimiento conservando sus lecturas y avisos |
| **Sacar del seguimiento** | Tras pedir la contraseña de acceso, la devuelve a la libreta como tuya y pierde lecturas y avisos |
| **Editar apodo** | En una wallet enlazada, renombra su seguimiento |
| **Es mía** / **Es ajena** | Desde la ventana de un movimiento, marca la contraparte |

Las filas ya importadas a Transacciones con esa contraparte se reetiquetan al marcarla, al quitar la marca y al enlazar o desenlazar una wallet propia.

### Movimientos entre wallets propias

Un movimiento hacia o desde una dirección tuya cuenta como **entre wallets propias** en el historial, en los avisos y en Transacciones (en vez de enviada o recibida), y la contraparte se ve por su apodo.

- Las direcciones de tus wallets propias enlazadas cuentan como tuyas sin marcarlas: todas las de una clave pública y las ya usadas de una xpub, que se descubren en cada lectura y salen en **Direcciones**. Una marca manual manda sobre eso.
- Una transacción solo es entre wallets propias si **todas** sus contrapartes son tuyas.

**El dinero que entra de terceros hay que verificarlo a mano.** Sale como **Pendiente de verificar** en el seguimiento y no se importa ni suma a la posición hasta que abres el movimiento y eliges **Entrada real** o **Entre mis wallets**. Las filas importadas como recibidas antes de existir esto, y las importadas a las que les quitas la verificación, siguen en **Cripto › Transacciones** como **Pendiente de verificar** y no cuentan.

En el detalle de un movimiento, una sola transacción de una wallet tuya se puede marcar **Entre mis wallets** o como recibida/enviada, diga lo que diga su dirección. Así, lo que compraste en un exchange y retiraste a tu wallet no vuelve a sumar a la posición y solo se descuenta su comisión.

- **Entre mis wallets** añade también las dos direcciones a **Direcciones** como tuyas. **Desmarca la de la otra dirección si es de un exchange**: si no, todos sus movimientos, pasados y futuros, cuentan como entre wallets propias sin verificarlos.
- Al quitar la marca salen las direcciones que añadió, salvo que otra marca las siga necesitando o les hayas puesto apodo.

### Filas importadas y comisiones

Pulsar una fila en **Cripto › Transacciones** abre la ventana del movimiento; si no se encuentra (una fila escrita a mano o que la red ya no devuelve), enseña los datos de la fila.

- Las filas importadas vienen de la blockchain y están **bloqueadas**, también en el servidor. Su menú solo ofrece **Comisión y clasificación** y **Editar nota**.
- **Eliminar** solo aparece si ya no queda una wallet propia enlazada de esa red; con una enlazada, la fila borrada volvería en la siguiente sincronización.
- Ya no se añaden filas a mano. Las escritas a mano que ya existan se pueden editar o borrar.

Comisiones de red:

- **Sincronizar** importa lo que tu wallet pagó en comisiones sin mover la moneda (enviar un token, aprobaciones, swaps y transacciones fallidas en ETH, BNB, SOL y XRP) como una fila **Entre wallet** que solo descuenta la comisión de la posición de esa moneda.
- Un recibo desde una dirección tuya descuenta la comisión de su transacción, salvo en Bitcoin y en tokens.
- En ETH, BNB, SOL y XRP la comisión se propone de la red y se puede cambiar; en Bitcoin y en tokens la escribes tú.
- En Bitcoin, márcala solo si todo lo movido sigue siendo tuyo: el cambio a una dirección sin enlazar hace que la cantidad no sea exacta. Enlaza esa wallet con su xpub.

### Tokens: verificados e imitaciones

Los tokens de Ethereum y BNB (ERC-20/BEP-20, memecoins incluidas) se importan a la cripto de Activos o a la stablecoin activada con su mismo símbolo. Si no hay ninguna, se avisa y no se importan.

Como cualquiera puede crear un token con cualquier símbolo, la columna **Token** del historial enseña el contrato de cada uno (enlace a Etherscan/BscScan y un punto de color por contrato) y su estado:

| Estado | Significado |
| --- | --- |
| **Sin verificar** | Se importa por su símbolo |
| **Verificado** | Contrato auténtico, confirmado por ti o por las listas públicas |
| **Imitación** | No se importa; el filtro **Imitaciones** los reúne |

Las acciones de cada token están en el menú **···** al final de su fila (**Ver ↗** queda fuera), y cada opción actúa sobre el contrato de su propia fila aunque cambies el filtro o las fechas.

**Reconocimiento automático.** Un contrato que aparece en las listas públicas de Uniswap o CoinGecko sale ya como **Verificado**, y los demás contratos con su símbolo en esa red, como imitación (también al importar). Las listas se descargan enteras una vez al día, así que ningún tercero ve qué tokens tienes. Se configuran en `listas_tokens`; vacío desactiva el reconocimiento.

**Tu decisión manda** sobre las listas y sobre las reglas:

| Acción | Efecto |
| --- | --- |
| **Verificar** | Marca el contrato auténtico (compruébalo antes en el explorador o en la web del proyecto). Cualquier otro contrato con ese símbolo en esa red pasa a imitación y deja de importarse. La confirmación enseña el contrato completo y avisa de señales de copia: otros contratos con el mismo símbolo entre los movimientos leídos, caracteres raros en el símbolo o un token que solo has recibido |
| **Quitar** | Deshace **Verificar** |
| **Confirmar** | Ancla un contrato verificado por las listas, aunque las listas cambien |
| **Es imitación** | Marca como spam un token (deja de importarse) |
| **No es imitación** | Desmiente una imitación detectada; se importa por su símbolo, como uno sin verificar |
| **Deshacer** | Vuelve a la detección automática |
| **Es sospechoso** / **No es sospechoso** | Etiqueta ámbar **Sospechoso** solo para ti (en el historial y en el visor de tokens); no cambia el estado ni lo que se importa |

Casos especiales:

- Los símbolos se comparan sin acentos ni marcas: un token que se llama como la moneda de la red (un «ETH» falso, o «ĖŢḤ») se detecta como imitación y, aunque lo marques como no imitación, nunca se suma a la moneda de la red.
- Un movimiento de la moneda propia de una red (BTC, ETH, BNB, SOL o XRP) sale como **BTC real · moneda de la red**: no tiene contrato, así que no puede ser una imitación.
- Los tokens SPL de Solana y las divisas emitidas del XRP Ledger no se leen, así que nunca aparecen como esa moneda.

### Precio de tokens y Watchlist

En el visor de tokens, un token sin activo asociado ofrece **Poner ticker de precio**:

1. Elige el proveedor (TradingView por defecto, Finnhub, EODHD, Yahoo Finance o Alpha Vantage).
2. Escribe el ticker (p. ej. `BINANCE:PEPEUSDT`) o búscalo con **Buscar**, que previsualiza el precio y la variación diaria de cada resultado como al añadir un activo.
3. Se comprueba contra el proveedor antes de guardarlo.

Desde entonces valora el token en euros, también por encima de un activo asociado por símbolo, y se cambia o se quita desde el mismo menú.

La lista **Seguimiento** de la Watchlist enseña la moneda de cada red que sigues y cada token visto en tus wallets (sin las imitaciones), cotizados con su ticker o con su activo. De cada token solo se recuerdan contrato y símbolo, nunca saldos, cifrados junto a las wallets y hasta 2.000. El menú **···** de cada fila o tarjeta tiene también **Poner ticker de precio**, que ahí vale además para la moneda de cada red (ese ticker solo la cotiza en esa lista). Los filtros de origen de la Watchlist (**Portfolio**, **Operaciones**, **Nuevos**, **Seguimiento**) enseñan uno cada vez.

### Copias de seguridad de las wallets

- Las copias llevan siempre las wallets enlazadas (wallets, libreta, marcas, tokens y lo que añadas al catálogo) dentro del paquete cifrado, protegidas con la contraseña de las copias o, si no la hay, con la de acceso a la web.
- **Incluir las claves de API en las copias**, en **Ajustes**, decide solo sobre las claves de API.
- Una exportación manual (**Ajustes › Datos › Exportar como ZIP**) lleva las wallets si marcas **Incluir wallets y claves públicas**, y las claves de API si marcas **Incluir APIs**. Al exportar se ofrece una contraseña opcional: con ella van cifradas y se pide al importar; sin ella van en claro y el ZIP es un secreto. El botón **?** junto a las casillas lo explica.
- Al restaurar se vuelven a cifrar con la `SECRET_KEY` de este servidor, y la primera revisión de cada wallet solo memoriza lo que hay, sin avisos.

### Límites y avisos de la tarjeta

- No hay límite de wallets enlazadas, pero cada una es una consulta más en cada revisión: el tope real son los límites gratuitos de las APIs (Etherscan, Solana).
- Las wallets ajenas se revisan como mucho cada `ajenas_cada_minutos` (6 horas por defecto), sea cual sea el intervalo elegido.
- **Sincronizar** avisa si llega a `max_movimientos`, porque lo anterior se queda fuera de Transacciones.
- El total solo cuenta la moneda de cada red, no los tokens. Su precio sale del ticker puesto en **Análisis › Seguimiento**, del activo de la wallet o de una cripto con el símbolo de la red en el portfolio activo; sin ninguno, un mínimo en euros no filtra los avisos.

La tarjeta de un seguimiento avisa cuando:

- fallan las revisiones de fondo (y dice por qué);
- entre dos revisiones hubo más movimientos de los que se pueden leer (cada una lee 25 y, si ninguno es conocido, hasta 200);
- hay avisos sospechosos sin entregar (se reintentan en la siguiente revisión).

### Dónde se guarda cada cosa

| Ruta | Contenido | Notas |
| --- | --- | --- |
| `API/wallets.key` | Wallets propias y libreta de direcciones | Cifrado con `SECRET_KEY` |
| `API/wallets_ajenas.json` | Wallets ajenas que sigues | Sin cifrar (son direcciones públicas de otros), fuera de git. Las que estuvieran en `wallets.key` pasan aquí en el siguiente guardado |
| `API/wallets_lecturas/` | Historial, tokens y UTXOs leídos por wallet | Cifrado con `SECRET_KEY`; fuera de git y de las copias, porque se regenera leyendo la red |
| `API/carteras.key` | Tus cambios al catálogo de carteras conocidas | Cifrado con la misma `SECRET_KEY` que las wallets |
| `API/satoshi_vigilancia.json` | Estado de la vigilancia de las monedas de Satoshi | Fuera de git |
| `python/core/datos/carteras_conocidas.json` | Catálogo de carteras conocidas de serie | Incluido en el proyecto |
| `python/core/datos/satoshi_monedas.csv.gz` | Foto de las monedas de Satoshi sin gastar | Incluido en el proyecto |

Los tokens verificados y marcados y los tokens vistos se guardan cifrados junto a las wallets.

### Configuración (`[wallets]`)

Sección `[wallets]` de `config.ini`. Cada clave tiene su variable de entorno equivalente, indicada en el propio `config.ini`.

| Clave | Por defecto | Para qué |
| --- | --- | --- |
| `esplora_url` | `https://mempool.space/api` | API Esplora de Bitcoin (puede ser tu nodo) |
| `esplora_url_respaldo` | `https://blockstream.info/api` | Se usa si la principal no conecta, responde 5xx o limita; tras un fallo se va directo a ella unos minutos. Para no usar respaldo, pon la misma URL que en `esplora_url` |
| `solana_rpc_url` | `https://api.mainnet-beta.solana.com` | RPC de Solana |
| `xrpl_rpc_url` | `https://s1.ripple.com:51234/` | RPC de XRP Ledger |
| `ajenas_cada_minutos` | `360` | Intervalo mínimo de revisión de las wallets ajenas |
| `max_movimientos` | `200` | Movimientos más recientes leídos por wallet en cada sincronización |
| `max_tokens_visor` | `40` | Tokens cuyo saldo lee el visor de tokens |
| `plazo_segundos` | `75` | Tiempo máximo de una sincronización |
| `plazo_vigilancia_segundos` | `300` | Tiempo máximo de la lectura de una wallet en segundo plano (`WALLETS_PLAZO_VIGILANCIA_SEGUNDOS`) |
| `listas_tokens` | Uniswap y CoinGecko | Listas públicas de tokens; vacío desactiva el reconocimiento automático |

El resto de claves (`esplora_intervalo_segundos`, `gap_limit`, `max_historial`, `listas_tokens_horas`) están comentadas en `config.ini`.
