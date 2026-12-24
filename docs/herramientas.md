# Documentación de las herramientas

Qué hace cada herramienta de **Análisis › Herramientas**, qué datos pide, un ejemplo con su captura y
cuándo usarla, en el mismo orden que en la aplicación. Los ejemplos usan una cartera inventada.

En la aplicación, cada herramienta abre su apartado con el botón **Documentación** de su cabecera, y
**Guía completa** muestra todos.

## Índice

### [Proyección](#proyeccion)

- [Interés compuesto](#proyeccion-interes)
- [Regla del 72](#proyeccion-regla72)
- [Independencia financiera](#proyeccion-fire)
- [Desacumulación](#proyeccion-desacumulacion)
- [Monte Carlo](#proyeccion-montecarlo)
- [Rentabilidad real](#proyeccion-rentabilidad-real)

### [Rendimiento](#rendimiento)

- [Rentabilidad](#rendimiento-rentabilidad)
- [CAGR](#rendimiento-cagr)
- [Rentabilidad por dividendo](#rendimiento-rent-dividendo)

### [Cartera](#cartera)

- [Precio medio](#cartera-precio-medio)
- [Simular compra](#cartera-simular-compra)
- [Rebalanceo](#cartera-rebalanceo)
- [Tamaño de posición](#cartera-tamano-posicion)
- [Recuperar una caída](#cartera-recuperacion)
- [DCA o todo de golpe](#cartera-dca-vs-unico)

### [Fiscal](#fiscal)

- [Simular venta](#fiscal-simular-venta)
- [Compensar pérdidas](#fiscal-compensacion)
- [IRPF del ahorro](#fiscal-irpf-ahorro)
- [Doble imposición](#fiscal-doble-imposicion)

### [Mercado](#mercado)

- [Ratio Oro/Plata](#mercado-ratio-oro-plata)
- [Oro y plata](#mercado-metales)
- [Oro / Bitcoin](#mercado-ratio-oro-btc)
- [Divisas](#mercado-divisas)
- [Equivalencias](#mercado-equivalencias)
- [Capitalización objetivo](#mercado-capitalizacion)
- [Ratio entre dos activos](#mercado-ratio-a-b)
- [Comparar activos](#mercado-comparador)

### [Propias](#propias)

- [Regla del 4 %](#propias-regla-del-4)
- [Nueva herramienta](#propias-nueva-herramienta)

<a id="proyeccion"></a>

## Proyección

Calculadoras sobre lo que todavía no ha pasado. Todas trabajan con tus hipótesis: cambian con ellas y no predicen nada.

<a id="proyeccion-interes"></a>

### Interés compuesto

Proyecta cuánto acumularás con un capital inicial y una aportación mensual constante a una rentabilidad fija. Capitaliza cada mes y separa lo que has puesto tú de lo que han generado los intereses.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Capital inicial | Euros con los que empiezas. Puede ser 0 |
| Aportación mensual | Euros que añades cada mes |
| Rentabilidad anual | En %, nominal. La mensual es la anual dividida entre 12 |
| Horizonte | Años completos, de 1 a 100 |

#### Ejemplo

Con 5000 € iniciales, 200 € al mes y un 6 % anual durante 20 años se llega a **108.959,20 €**. De ellos, 53.000 € son aportaciones y 55.959,20 € son intereses: el dinero aportado se multiplica por 2,06.

![Interés compuesto en funcionamiento](../img/documentacion/proyeccion/interes.webp)

#### Casos de uso

- Ver cuánto pesa el tiempo frente a la aportación: prueba el doble de años y luego el doble de dinero
- Fijar una aportación mensual para llegar a una cifra
- Comparar dos rentabilidades para apreciar el coste de una comisión alta

> **Ten en cuenta:** El resultado es bruto y en euros del futuro: no descuenta impuestos, comisiones ni inflación. Para verlo en euros de hoy, usa la rentabilidad real que da [Rentabilidad real](#proyeccion-rentabilidad-real).

<a id="proyeccion-regla72"></a>

### Regla del 72

Dos cálculos rápidos con la misma regla: cuántos años tarda una inversión en duplicarse (72 entre la rentabilidad) y qué rentabilidad hace falta para duplicarla en un plazo (72 entre los años).

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Rentabilidad anual | En %. Da los años para doblar |
| Años objetivo | Da la rentabilidad necesaria |

#### Ejemplo

Al 6 % anual, el dinero se dobla en **12 años**. Para doblarlo en 8 años haría falta un **9 %** anual.

![Regla del 72 en funcionamiento](../img/documentacion/proyeccion/regla72.webp)

#### Casos de uso

- Hacerse una idea sin abrir una hoja de cálculo
- Aplicarla a la inflación: al 3 %, los precios se doblan en unos 24 años
- Comprobar si una promesa de rentabilidad es creíble

> **Ten en cuenta:** Es una aproximación que funciona bien entre el 4 % y el 12 %. Fuera de ese rango, usa [Interés compuesto](#proyeccion-interes) o [CAGR](#rendimiento-cagr).

<a id="proyeccion-fire"></a>

### Independencia financiera

Calcula el patrimonio que necesitas para vivir de tu cartera (gastos anuales entre la tasa de retirada) y cuánto tardarás en alcanzarlo con lo que tienes y lo que aportas.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Gastos anuales | Lo que gastas en un año, en euros de hoy |
| Tasa de retirada | % de la cartera que sacarías cada año. La referencia habitual es el 4 % |
| Patrimonio actual | A mano o con **Cargar mi patrimonio**, que trae tu patrimonio neto (activos menos deudas) |
| Aportación mensual | Lo que ahorras e inviertes cada mes |
| Rentabilidad real anual | En %, con la inflación ya descontada |

#### Ejemplo

Quien gasta 24.000 € al año necesita **600.000 €** con una tasa del 4 %. Con 80.000 € ya invertidos (el 13,3 % del camino), 900 € al mes y un 4 % real, lo alcanza en **23 años y 1 mes**.

![Independencia financiera en funcionamiento](../img/documentacion/proyeccion/fire.webp)

#### Casos de uso

- Poner cifra y fecha a la independencia financiera
- Ver cuánto adelanta la fecha gastar menos, que cuenta dos veces: baja el objetivo y deja más para aportar
- Probar una tasa más prudente, como el 3 %

> **Ten en cuenta:** Escribe una rentabilidad **real**, no la nominal: con la nominal, el plazo sale demasiado corto. El patrimonio neto incluye la vivienda si la tienes apuntada, y de ella no se vive; réstala si es tu caso.

<a id="proyeccion-desacumulacion"></a>

### Desacumulación

Dice cuánto dura un capital si cada año retiras una cantidad que sube con la inflación. La retirada se hace al empezar el año y el resto sigue invertido.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Capital inicial | Euros al empezar a retirar |
| Retirada el primer año | Euros. Los siguientes años sube con la inflación |
| Rentabilidad nominal anual | En %, sin descontar la inflación |
| Inflación anual | En %. Es tu hipótesis: no se rellena sola |

#### Ejemplo

400.000 € de los que se retiran 20.000 € el primer año, con un 5 % de rentabilidad y un 2,5 % de inflación, duran **26 años y 10 meses**. Para no tocar nunca el capital en euros de hoy, la primera retirada tendría que bajar a **9523,81 €**.

![Desacumulación en funcionamiento](../img/documentacion/proyeccion/desacumulacion.webp)

#### Casos de uso

- Planificar la jubilación o un periodo sin ingresos
- Comparar retirar 20.000 € o 18.000 € al año
- Saber qué renta es sostenible para siempre

> **Ten en cuenta:** Supone la misma rentabilidad todos los años. En la realidad, varios años malos al principio agotan el capital mucho antes; [Monte Carlo](#proyeccion-montecarlo) ayuda a hacerse una idea de esa dispersión.

<a id="proyeccion-montecarlo"></a>

### Monte Carlo

Simula miles de trayectorias posibles de tu inversión, con meses buenos y malos al azar, y resume el rango de resultados en lugar de dar una sola cifra.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Capital inicial | Euros con los que empiezas |
| Aportación mensual | Euros que añades a final de cada mes |
| Rentabilidad media anual | En % |
| Volatilidad anual | En %. Cuánto se mueve la inversión alrededor de su media |
| Horizonte | De 1 a 100 años |
| Simulaciones | De 10 a 10.000 |

#### Ejemplo

10.000 € y 300 € al mes durante 20 años, con un 7 % de media y un 15 % de volatilidad, acaban en **167.667,96 €** en el caso mediano. En uno de cada diez casos quedan por debajo de 92.482,17 € (P10) y en otro, por encima de 316.660,43 € (P90). Hay un 5,7 % de probabilidad de terminar con menos de los 82.000 € aportados.

![Monte Carlo en funcionamiento](../img/documentacion/proyeccion/montecarlo.webp)

#### Casos de uso

- Ver el riesgo que esconde una proyección en línea recta
- Comparar una cartera agresiva con otra tranquila: cambia la volatilidad y mira el P10
- Decidir si puedes asumir el escenario malo

> **Ten en cuenta:** **Usar las de mi cartera** rellena la rentabilidad y la volatilidad con tu histórico; con menos de un año de datos son poco fiables y la herramienta avisa. Los números cambian un poco en cada ejecución porque son aleatorios. El modelo no reproduce los desplomes extremos de los mercados reales.

<a id="proyeccion-rentabilidad-real"></a>

### Rentabilidad real

Calcula lo que gana de verdad una cuenta remunerada, una letra o un bono después de pagar impuestos y descontar la inflación.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Rentabilidad nominal anual (TAE) | En %, la que anuncia el producto |
| Inflación anual | En %. Es tu hipótesis |
| Tipo del IRPF sobre el rendimiento | En %. Solo se aplica si hay ganancia |
| Capital | Euros invertidos |
| Plazo | Años |

#### Ejemplo

Un 3 % TAE con un 2,5 % de inflación y un 19 % de IRPF deja una rentabilidad real de **−0,07 %**. A los 5 años, los 10.000 € se han convertido en 11.275,50 €, pero compran lo mismo que 9965,90 € de hoy.

![Rentabilidad real en funcionamiento](../img/documentacion/proyeccion/rentabilidad-real.webp)

#### Casos de uso

- Decidir si un depósito protege tus ahorros o solo lo parece
- Comparar productos con distinta fiscalidad
- Obtener la rentabilidad real que piden otras herramientas

> **Ten en cuenta:** Los impuestos se descuentan cada año. Un fondo que difiere el pago hasta la venta rinde algo más que lo que sale aquí.

<a id="rendimiento"></a>

## Rendimiento

Calculadoras para medir una inversión con los datos escritos a mano. Las cifras de tu cartera real están en Métricas.

<a id="rendimiento-rentabilidad"></a>

### Rentabilidad

Mide el resultado de una posición con dividendos y comisiones incluidos: lo ganado en euros, el porcentaje total y el equivalente anual.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Precio de compra | En euros. Vale el precio de una unidad o el importe total, pero igual en todos los campos |
| Precio de venta / actual | En euros |
| Dividendos cobrados | Suma de lo cobrado |
| Comisiones totales | Suma de compra, venta y custodia |
| Tiempo en cartera | Años; admite decimales (0,5 son seis meses) |

#### Ejemplo

Se compró por 2000 €, hoy vale 2600 €, ha pagado 120 € en dividendos y ha costado 20 € en comisiones. La ganancia es de **700 €**, un 35 % en total y un **10,52 % anual** en los 3 años.

![Rentabilidad en funcionamiento](../img/documentacion/rendimiento/rentabilidad.webp)

#### Casos de uso

- Comparar inversiones que duraron tiempos distintos
- Ver cuánto aportan los dividendos al resultado
- Medir algo que no está en la aplicación

> **Ten en cuenta:** No mezcles importes por unidad con importes totales. Con menos de un año, la cifra anualizada exagera: un 5 % en un mes no significa un 80 % al año. No descuenta impuestos.

<a id="rendimiento-cagr"></a>

### CAGR

Da la tasa de crecimiento anual compuesta entre dos valores: el porcentaje fijo que, repetido cada año, lleva del inicial al final.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Valor inicial | En euros, mayor que 0 |
| Valor final | En euros |
| Periodo | Años entre los dos valores; admite decimales |

#### Ejemplo

Pasar de 10.000 € a 16.000 € en 6 años es un crecimiento total del 60 %, que equivale a un **8,15 % anual**.

![CAGR en funcionamiento](../img/documentacion/rendimiento/cagr.webp)

#### Casos de uso

- Comparar fondos o índices en periodos distintos
- Medir el crecimiento de un sueldo, un alquiler o las ventas de una empresa
- Pasar una rentabilidad acumulada a anual

> **Ten en cuenta:** Solo mira el principio y el final: no dice nada de las caídas intermedias. Tampoco sirve si has metido o sacado dinero por el camino, porque contaría tus aportaciones como ganancia.

<a id="rendimiento-rent-dividendo"></a>

### Rentabilidad por dividendo

Calcula el rendimiento por dividendo de una acción y lo que cobrarías con tus acciones, antes y después de la retención.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Precio actual por acción | En euros |
| Dividendo anual por acción | Suma de todos los pagos del año |
| Número de acciones | Las que tienes o piensas comprar |
| Retención | En %. En España, el 19 % |

#### Ejemplo

Una acción a 48 € que reparte 1,68 € al año rinde un **3,50 %**. Con 100 acciones son 168 € brutos y **136,08 € netos**, unos 11,34 € al mes.

![Rentabilidad por dividendo en funcionamiento](../img/documentacion/rendimiento/rent-dividendo.webp)

#### Casos de uso

- Comparar dividendos de varias empresas
- Calcular cuántas acciones hacen falta para una renta mensual
- Ver tu rendimiento sobre coste: pon tu precio de compra en lugar del actual

> **Ten en cuenta:** Un rendimiento muy alto suele venir de una caída del precio, no de un pago generoso, y puede anticipar un recorte. Para acciones extranjeras mira también [Doble imposición](#fiscal-doble-imposicion).

<a id="cartera"></a>

## Cartera

Ayudan a decidir sobre tu cartera. Varias cargan tus posiciones guardadas; ninguna modifica nada.

<a id="cartera-precio-medio"></a>

### Precio medio

Calcula el precio medio ponderado de varias compras del mismo activo. Puedes escribirlas o cargar las que ya tienes guardadas.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Cargar mis compras de… | Opcional. Elige un activo y pulsa **Cargar** para traer sus compras |
| Precio | Precio por unidad de cada compra |
| Cantidad | Unidades de cada compra; admite decimales |

#### Ejemplo

Al cargar Inditex aparecen sus dos compras: 50 acciones a 32 € y 50 a 50 €. El precio medio es de **41 €**, con 4100 € invertidos en 100 acciones.

![Precio medio en funcionamiento](../img/documentacion/cartera/precio-medio.webp)

#### Casos de uso

- Saber a qué precio dejas de perder
- Añadir una fila con una compra hipotética y ver cómo mueve la media
- Calcular la media de un activo que no tienes registrado

> **Ten en cuenta:** Cargar las compras sustituye las filas que hubiera. Solo cuenta compras: si has vendido parte, la media no coincide con la de la ficha del activo, y para Hacienda manda el FIFO, que es lo que usa [Simular venta](#fiscal-simular-venta).

<a id="cartera-simular-compra"></a>

### Simular compra

Enseña cómo quedaría tu cartera tras una compra: unidades que te llevas, nuevo precio medio, peso de la posición y rentabilidad latente, siempre con el valor de antes al lado.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Modo | **Automático** usa tu posición, el precio de mercado y el valor de tu cartera. **Manual** pide todos los datos |
| Activo | Solo en automático. Uno de los que tienes dados de alta |
| Lo que inviertes | Importe, en la moneda del activo |
| Precio de compra | Sale el de mercado; cámbialo para simular una orden limitada |
| Posición, precio medio y valor de la cartera | Solo en manual. El valor de la cartera debe incluir esta posición |

#### Ejemplo

Invertir 3000 € en Fondo Mundial a 170,36 € compra **17,60976755 unidades**. El precio medio sube de 113 € a 121,59 € y el fondo pasa del 47,05 % al 51,11 % de la cartera, por lo que aparece el aviso de concentración.

![Simular compra en funcionamiento](../img/documentacion/cartera/simular-compra.webp)

#### Casos de uso

- Decidir cuánto comprar sin que un activo pese demasiado
- Ver cuánto baja el precio medio al promediar en una caída
- Estudiar la entrada en un activo nuevo con el modo manual

> **Ten en cuenta:** El dinero de la compra se cuenta como aportación nueva, no como un traspaso desde otro activo. El aviso de concentración salta al pasar del 20 %: es una referencia de diversificación, no una norma. No incluye comisiones.

<a id="cartera-rebalanceo"></a>

### Rebalanceo

Agrupa tu cartera por tipo de activo, la compara con el reparto que quieres y dice cuánto comprar o vender de cada tipo.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Cargar mi cartera | Trae el valor y el peso de cada tipo de activo |
| Objetivo (%) | Peso que quieres para cada tipo. Empieza en el actual y todos juntos deben sumar 100 % |
| Aportación nueva | Opcional. Con ella, el ajuste se hace solo comprando |

#### Ejemplo

Con un objetivo de 50 % en ETF, 20 % en acciones, 20 % en materias primas y 10 % en cripto, las acciones se pasan 11,3 puntos. Hay que vender **4105,94 €** de acciones y repartirlos, sobre todo en materias primas (3031,19 €).

![Rebalanceo en funcionamiento](../img/documentacion/cartera/rebalanceo.webp)

#### Casos de uso

- Revisar la cartera una o dos veces al año
- Decidir a qué destinar la próxima aportación para corregir el reparto sin vender
- Probar un reparto distinto antes de aplicarlo

> **Ten en cuenta:** Vender para rebalancear tributa. Prueba primero con una aportación y, si no basta, pasa la venta por [Simular venta](#fiscal-simular-venta). Los activos sin tipo de cambio disponible se suman en su moneda, y se avisa.

<a id="cartera-tamano-posicion"></a>

### Tamaño de posición

Calcula cuántas unidades comprar para que, si salta el stop, pierdas solo el porcentaje de tu capital que has decidido arriesgar.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Capital de la cartera | A mano o con **Cargar mi cartera**, que trae el valor de tus inversiones |
| Riesgo por operación | En % del capital. Lo habitual es entre el 0,5 % y el 2 % |
| Precio de entrada | En euros |
| Stop loss | Precio al que cortarías la pérdida. Por encima de la entrada se toma como posición corta |
| Precio objetivo | Opcional. Da la relación entre beneficio y riesgo |
| Comisiones de compra y venta | Se descuentan del riesgo |

#### Ejemplo

Con 20.000 € y un riesgo del 1 %, lo máximo que se puede perder son 200 €. Entrando a 50 € con el stop en 46 € y 4 € de comisiones salen **49 unidades**: 2450 €, el 12,3 % del capital. Con el objetivo en 62 €, se buscan 3 € por cada euro arriesgado.

![Tamaño de posición en funcionamiento](../img/documentacion/cartera/tamano-posicion.webp)

#### Casos de uso

- Dimensionar una operación por lo que puedes perder y no por lo que te apetece comprar
- Descartar operaciones con una relación menor de 1 : 1
- Ver cómo un stop más lejano obliga a comprar menos

> **Ten en cuenta:** El stop no garantiza el precio: si el mercado abre con un hueco, la pérdida puede ser mayor que la calculada.

<a id="cartera-recuperacion"></a>

### Recuperar una caída

Dice cuánto tiene que subir una inversión para volver a donde estaba y cuántos años llevaría. Incluye una tabla de referencia del −10 % al −90 %.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Caída | En %, entre 0 y 100 |
| Comisiones | En %. Coste de vender o de cambiar de producto, que también hay que recuperar |
| Rentabilidad anual esperada | En %. Da los años |

#### Ejemplo

Tras caer un 35 % hace falta subir un **53,85 %**. A un 7 % anual son **6,4 años**.

![Recuperar una caída en funcionamiento](../img/documentacion/cartera/recuperacion.webp)

#### Casos de uso

- Entender por qué limitar las pérdidas importa más que acertar las subidas
- Decidir si esperar o cambiar a otra inversión, contando el coste del cambio
- Poner en contexto la caída de un activo de tu cartera

> **Ten en cuenta:** La subida necesaria es aritmética: que haga falta no quiere decir que vaya a ocurrir.

<a id="cartera-dca-vs-unico"></a>

### DCA o todo de golpe

Compara, con los precios históricos de un activo, invertir todo el importe en un día frente a repartirlo en aportaciones mensuales iguales (DCA).

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| De tu cartera o ticker | Elige un activo o escribe un ticker de TradingView, como `NASDAQ:AAPL`, y pulsa **Cargar histórico** |
| Importe total | En la divisa en que cotiza el activo |
| Repartido en | Meses de aportaciones |
| Empezando en | Mes de inicio. Por defecto, hace cinco años |

#### Ejemplo

12.000 USD en el ETF `AMEX:SPY` desde diciembre de 2021: de golpe serían hoy 19.686,13 USD y repartidos en 12 meses, **21.297,15 USD**, porque 2022 fue un año de caídas. Pero en toda su historia ganó invertir de golpe el **74 %** de las veces (169 de 228 periodos).

![DCA o todo de golpe en funcionamiento](../img/documentacion/cartera/dca-vs-unico.webp)

#### Casos de uso

- Decidir qué hacer con una herencia, una paga extra o la venta de un piso
- Comprobar si el DCA habría ayudado justo antes de una caída
- Ver cómo cambia la respuesta entre un índice y una criptomoneda

> **Ten en cuenta:** Son precios sin dividendos, comisiones ni interés del dinero que espera. El porcentaje de victorias compara las dos opciones al terminar las aportaciones, no a día de hoy.

<a id="fiscal"></a>

## Fiscal

Previsiones con la normativa española del IRPF. Son orientativas: no sustituyen a la declaración ni a un asesor, y no guardan nada.

<a id="fiscal-simular-venta"></a>

### Simular venta

Contesta cuánto te quedaría si vendieras hoy: qué lotes se consumen por FIFO, la ganancia que declararías y el impuesto que añade esa venta.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Activo | Uno de los que tienes en cartera |
| Cantidad a vender | Unidades. Al calcular se indica cuántas tienes |
| Precio de venta | Sale el de mercado; se puede cambiar |
| Comisión | De la venta, en la moneda del activo |
| Fecha | dd-mm-aaaa. Por defecto, hoy |

#### Ejemplo

Vender 60 acciones de Inditex a 59,58 € con 5 € de comisión consume las 50 primeras (compradas a 32 €) y 10 de las segundas (a 50 €). La ganancia es de 1469,80 €, el impuesto de 279,26 € y quedan limpios **3290,54 €**.

![Simular venta en funcionamiento](../img/documentacion/fiscal/simular-venta.webp)

#### Casos de uso

- Saber el neto antes de dar la orden
- Decidir si vender este año o esperar al siguiente
- Ver qué parte de la posición puedes vender sin una ganancia alta

> **Ten en cuenta:** El impuesto es el que **añade** esta venta a las que ya llevas en el año, por eso puede cambiar de tramo o salir a 0 si compensas pérdidas. Si vendes con pérdidas y has recomprado dentro del plazo de la regla de los dos meses, se avisa de que esa pérdida no cuenta todavía.

<a id="fiscal-compensacion"></a>

### Compensar pérdidas

Revisa tus posiciones en pérdidas y calcula cuánto IRPF te ahorrarías vendiéndolas este año, una a una y todas juntas, y desde qué día podrías recomprar.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Fecha de la venta | dd-mm-aaaa. Por defecto, hoy |

#### Ejemplo

Con 1050 € de ganancias en el año, la cuota es de 199,50 €. Vender Telefónica, que pierde 360 €, la rebaja en **68,40 €**. Para que esa pérdida cuente, no se podría recomprar hasta el 25-02-2027.

![Compensar pérdidas en funcionamiento](../img/documentacion/fiscal/compensacion.webp)

#### Casos de uso

- Repasar la cartera en noviembre o diciembre, antes de cerrar el año
- Elegir qué posición vender si solo quieres deshacerte de una
- Saber cuándo recomprar sin perder la compensación

> **Ten en cuenta:** Usa los últimos precios guardados. Las posiciones sin cotización o con datos incompletos salen aparte como «Sin evaluar». Si no tienes ganancias que compensar, la pérdida no se pierde: se guarda para los cuatro años siguientes.

<a id="fiscal-irpf-ahorro"></a>

### IRPF del ahorro

Prevé la cuota de la base del ahorro de un año con lo que tienes registrado: ventas, dividendos e intereses de cuentas remuneradas. Aplica la compensación del 25 % entre rendimientos y ganancias, y las pérdidas pendientes de los cuatro años anteriores.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Año | El ejercicio. Por defecto, el actual |
| Retenciones ya practicadas | Opcional. Vacío, usa las anotadas en Dividendos e Intereses |

#### Ejemplo

210 € de dividendos brutos y 1050 € de ganancias por ventas dan una base de 1260 € y una cuota de 239,40 €. Ya se han retenido 39,90 €, así que quedarían **199,50 €** por pagar.

![IRPF del ahorro en funcionamiento](../img/documentacion/fiscal/irpf-ahorro.webp)

#### Casos de uso

- Reservar dinero para la declaración
- Ver el efecto de una venta ya registrada en el total del año
- Contrastar el borrador de la Renta

> **Ten en cuenta:** No incluye staking, renta fija, bonos ni lo que no esté registrado en la aplicación. Los dividendos en otra divisa sin tipo de cambio guardado quedan fuera, y se avisa. Las retenciones extranjeras no se restan como las españolas: van por [Doble imposición](#fiscal-doble-imposicion).

<a id="fiscal-doble-imposicion"></a>

### Doble imposición

Reparte la retención que te hizo otro país por un dividendo en tres partes: lo que recuperas en la Renta, lo que puedes reclamar a ese país y lo que se pierde.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Dividendo bruto | En euros, antes de cualquier retención |
| Retención en origen | En %. Está en el extracto de tu bróker |
| Límite del convenio | En %. El máximo que fija el convenio entre España y ese país; muchos lo ponen en el 15 % |
| Tu tipo del ahorro en España | En %. El 19 % en el primer tramo |

#### Ejemplo

De 200 € brutos retienen el 25 % (50 €) con un convenio del 15 %. Se deducen 30 € en la Renta, se pagan 8 € en España y quedan **142 €** netos. Los 20 € que exceden el convenio se reclaman al otro país; al recuperarlos, el neto sube a 162 €.

![Doble imposición en funcionamiento](../img/documentacion/fiscal/doble-imposicion.webp)

#### Casos de uso

- Rellenar la deducción por doble imposición de la Renta
- Decidir si compensa reclamar la devolución al otro país
- Comparar el dividendo neto de empresas de distintos países

> **Ten en cuenta:** Comprueba el límite en el convenio vigente con cada país: la aplicación no lo consulta. Reclamar puede tener costes y plazos que hacen que no compense con importes pequeños.

<a id="mercado"></a>

## Mercado

Usan cotizaciones de TradingView y tipos de cambio en línea, así que necesitan conexión. Las cifras de los ejemplos son del día de la captura.

<a id="mercado-ratio-oro-plata"></a>

### Ratio Oro/Plata

Calcula cuántas onzas de plata cuesta una de oro y lo compara con una media histórica de referencia, para ver cuál de los dos está caro respecto al otro.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Precio del oro | Por onza. A mano o con **Cargar precios guardados**, que lo busca entre tus activos |
| Precio de la plata | Por onza |
| Ratio histórico | Botón de la cabecera. Empieza en 60 y puedes poner el que prefieras; se recuerda |

#### Ejemplo

Con el oro a 3414,87 € y la plata a 39,75 €, el ratio es de **85,91**, un 43,2 % por encima de 60. A ratio 60, la plata valdría 56,91 €: está relativamente barata frente al oro.

![Ratio Oro/Plata en funcionamiento](../img/documentacion/mercado/ratio-oro-plata.webp)

#### Casos de uso

- Decidir cuál de los dos comprar
- Rotar entre oro y plata cuando el ratio se va a un extremo
- Seguir un indicador clásico de los metales

> **Ten en cuenta:** Los dos precios deben ir en la misma moneda y por onza troy. Que el ratio sea alto no obliga a que baje: puede seguir así durante años.

<a id="mercado-metales"></a>

### Oro y plata

Convierte entre peso y dinero: escribe los gramos y verás cuánto valen, o escribe un importe y verás cuánto metal compra. Tiene en cuenta la pureza de la pieza.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Metal | Oro o plata. Al cambiarlo se pide su precio |
| Pureza | De 24 a 9 quilates en oro; de fina al 80 % en plata |
| Precio por onza troy | En vivo, en tu moneda base. Se puede escribir a mano |
| Peso | En gramos, kilos u onzas troy |
| Importe | Se calcula solo al escribir el peso, y al revés |

#### Ejemplo

25 gramos de oro de 18 quilates contienen 18,75 g de oro puro (0,6028 onzas). Con la onza a 3415,13 €, valen **2058,73 €**.

![Oro y plata en funcionamiento](../img/documentacion/mercado/metales.webp)

#### Casos de uso

- Saber cuánto vale una joya por su metal antes de venderla
- Comparar el precio de una moneda o un lingote con el del metal que contiene
- Calcular cuántos gramos compras con un presupuesto

> **Ten en cuenta:** Es el valor del metal, no lo que te pagarán: quien compra oro usado descuenta su margen, y quien vende lingotes o monedas cobra una prima. La onza troy pesa 31,1035 g, no los 28,35 g de la onza común.

<a id="mercado-ratio-oro-btc"></a>

### Oro / Bitcoin

Calcula cuántas onzas de oro vale un bitcoin y lo compara con el ratio de referencia que hayas fijado.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Precio del oro | Por onza, en tu moneda base. **Cargar precios guardados** lo trae de tu cartera y lo convierte si hace falta |
| Precio de Bitcoin | En tu moneda base |
| Ratio ref. | Botón de la cabecera. Empieza en 20 onzas y se recuerda |

#### Ejemplo

Con el oro a 3414,87 € y Bitcoin a 45.155,38 €, un bitcoin vale **13,22 onzas**, un 33,9 % menos que la referencia de 20. A ese ratio, Bitcoin valdría 68.297,40 €.

![Oro / Bitcoin en funcionamiento](../img/documentacion/mercado/ratio-oro-btc.webp)

#### Casos de uso

- Medir Bitcoin contra otra reserva de valor en lugar de contra una divisa
- Decidir el reparto entre oro y Bitcoin
- Ver si una subida de Bitcoin es propia o de todo lo escaso

> **Ten en cuenta:** La referencia de 20 onzas es un punto de partida, no un valor justo: Bitcoin tiene poca historia. Ajústala a tu criterio.

<a id="mercado-divisas"></a>

### Divisas

Enseña la cotización de una divisa frente a otra, su gráfico de un día a cinco años y cuánto ha variado en cada periodo. También convierte importes.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Divisa y Contra | Las dos monedas del par. **Dar la vuelta** las intercambia |
| Cantidad | Importe que quieres convertir |
| Periodo | De 1 día a 5 años. También vale pulsar una tarjeta de Variación por periodo |

#### Ejemplo

Un euro son 1,0687 dólares, así que 250 € equivalen a **267,18 USD**. En el último año el euro ha bajado un 9,40 % frente al dólar, entre un máximo de 1,2018 y un mínimo de 1,0672.

![Divisas en funcionamiento](../img/documentacion/mercado/divisas.webp)

#### Casos de uso

- Preparar un viaje o una transferencia
- Ver cuánto ha influido el dólar en tus acciones americanas
- Elegir el momento de cambiar moneda

> **Ten en cuenta:** Es el tipo de mercado. Tu banco o tu bróker aplican uno peor, y la diferencia es su comisión.

<a id="mercado-equivalencias"></a>

### Equivalencias

Una lista de divisas y activos en la que escribes la cantidad de uno y ves a cuánto equivale en todos los demás. Al lado, el rendimiento de cada uno en el mismo gráfico.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Listas | Hasta 20, cada una con su nombre, sus elementos y sus cantidades |
| Añadir | Desde **Mi cartera** (uno o todos), con **Buscar** (acciones, ETF, cripto, metales) o como **Divisa**. Hasta 25 por lista |
| Cantidad | Escríbela en cualquier fila: las demás se recalculan |
| Periodo | De 1 día a 5 años |

#### Ejemplo

Tras añadir toda la cartera, 100 € equivalen a unos 0,0022 bitcoins, 0,587 participaciones de Fondo Mundial o algo más de 26 acciones de Telefónica. Al pulsar Telefónica se ven sus datos: un **+10,16 %** en el mes.

![Equivalencias en funcionamiento](../img/documentacion/mercado/equivalencias.webp)

#### Casos de uso

- Saber cuánto de un activo compras vendiendo otro
- Comparar de un vistazo cómo van todos tus activos en el mismo periodo
- Expresar un sueldo o un precio en oro o en bitcoins

> **Ten en cuenta:** Todo está en tu moneda base, así que el rendimiento de un activo en otra divisa incluye el tipo de cambio. Las listas se guardan en este navegador: en otro dispositivo no aparecen.

<a id="mercado-capitalizacion"></a>

### Capitalización objetivo

Dice qué capitalización tendría que alcanzar un activo para llegar a tu precio objetivo y la compara con la de Bitcoin, el oro y las referencias que añadas.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Buscar activo | Por nombre o ticker. Rellena el precio y, si TradingView lo publica, el suministro |
| Suministro | Monedas o acciones en circulación. Si no aparece, escríbelo a mano |
| Precio objetivo | En la divisa del activo |
| Referencias | Bitcoin y el oro están siempre. Puedes añadir otras, buscándolas o con la capitalización a mano |

#### Ejemplo

Para que Apple pase de 342,43 a 500 USD tiene que subir un 46 % y valer **7,27 billones de dólares**. Sería 7,48 veces la capitalización de Bitcoin y 0,29 veces la del oro.

![Capitalización objetivo en funcionamiento](../img/documentacion/mercado/capitalizacion.webp)

#### Casos de uso

- Comprobar si el precio que promete una criptomoneda es verosímil
- Comparar el tamaño de dos empresas
- Entender por qué un precio por unidad bajo no significa barato

> **Ten en cuenta:** Supone que el suministro no cambia. En criptomonedas que siguen emitiendo, o en empresas que recompran acciones, el precio real sería otro. La capitalización del oro es una estimación a partir de todo el que se ha extraído.

<a id="mercado-ratio-a-b"></a>

### Ratio entre dos activos

Divide el precio de un activo entre el de otro y sitúa el resultado de hoy dentro de su propia historia. Es la versión general de los ratios del oro.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Activo A y Activo B | De tu cartera o por ticker de TradingView, como `TVC:GOLD` |
| Periodo | Años que se tienen en cuenta, o todo el histórico común |

#### Ejemplo

El Nasdaq 100 frente al S&P 500, con sus ETF `NASDAQ:QQQ` y `AMEX:SPY`, en 5 años: el ratio es de **0,922**, un 9 % sobre su media, y está por encima del 89 % de los días del periodo. Aun así, sigue dentro de su rango habitual.

![Ratio entre dos activos en funcionamiento](../img/documentacion/mercado/ratio-a-b.webp)

#### Casos de uso

- Ver si un sector está caro frente al índice
- Comparar dos empresas competidoras
- Buscar extremos entre dos activos que suelen moverse juntos

> **Ten en cuenta:** Solo cuenta los días en que cotizan los dos. Si están en divisas distintas se avisa, porque el ratio mezcla el activo con el tipo de cambio. Un ratio en un extremo puede quedarse ahí si algo ha cambiado de verdad.

<a id="mercado-comparador"></a>

### Comparar activos

Solapa de dos a ocho activos en el mismo gráfico y compara su rentabilidad, CAGR, volatilidad, caída máxima y correlación.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Listas | Hasta 20 comparaciones con nombre |
| De tu cartera | Elige un activo y pulsa **Añadir** |
| Por ticker | Escribe un ticker, o un nombre y el proveedor donde buscarlo |
| Mostrar | % desde el inicio, o precio en escala logarítmica |
| Periodo | Tramo que se compara, contado desde el último día en común |

#### Ejemplo

En un año, Fondo Mundial sube un **17,6 %** con una caída máxima del 8,6 %; Inditex, un 5,9 %; y Bitcoin baja un 40,6 % con una volatilidad del 46,4 %. La correlación entre Inditex y Bitcoin es de 0,02: se mueven casi por separado.

![Comparar activos en funcionamiento](../img/documentacion/mercado/comparador.webp)

#### Casos de uso

- Elegir entre varios ETF parecidos
- Comprobar si un activo nuevo diversifica: busca una correlación baja con lo que ya tienes
- Comparar tu cartera con un índice, añadiendo su ticker

> **Ten en cuenta:** Cada activo va en su divisa, sin convertir, y sin dividendos. Se usan solo los días en que cotizan todos, de modo que el más joven limita el periodo. La correlación cambia con el tiempo y suele subir en las crisis.

<a id="propias"></a>

## Propias

Tus calculadoras. Se crean desde la página, sin código, o como ficheros en el servidor, que se explican en [herramientas-extra.md](herramientas-extra.md).

<a id="propias-regla-del-4"></a>

### Regla del 4 %

Calcula el capital necesario para vivir de la cartera y la renta mensual que daría la que ya tienes. Viene con la aplicación como ejemplo de herramienta hecha con ficheros.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Gasto anual | Lo que gastas en un año |
| Tasa de retirada | % que sacarías cada año |
| Cartera actual | Lo que tienes invertido |

#### Ejemplo

Para gastar 24.000 € al año con una tasa del 4 % hacen falta 600.000 €. Una cartera de 150.000 € daría **500 € al mes** y es el 25 % del camino: faltan 450.000 €.

![Regla del 4 % en funcionamiento](../img/documentacion/propias/regla-del-4.webp)

#### Casos de uso

- Una respuesta rápida, sin plazos ni aportaciones
- Copiarla como punto de partida para escribir la tuya

> **Ten en cuenta:** Para saber también cuándo llegarás, usa [Independencia financiera](#proyeccion-fire). Si no la quieres, borra `regla-del-4.html` y `regla-del-4.js` de `html/analisis/herramientas-extra/`.

<a id="propias-nueva-herramienta"></a>

### Nueva herramienta

El editor para crear tu propia calculadora: defines los datos que pide y la fórmula de cada resultado, y aparece como una pestaña más. Con **Editar** y **Borrar** la cambias después.

#### Datos que pide

| Campo | Detalles |
| --- | --- |
| Título y descripción | Lo que se ve en la pestaña y en la cabecera |
| Campos | Hasta 12. Cada uno con su etiqueta, su nombre en la fórmula, su unidad y su valor por defecto |
| Resultados | Hasta 12. Cada uno con su fórmula, su formato (número, moneda o porcentaje), sus decimales y un sufijo opcional |
| Fórmula | Admite `+ - * / ^`, paréntesis y las funciones `min`, `max`, `abs`, `round`, `sqrt`, `pow`, `ln`, `log`, `exp`, `floor` y `ceil` |

#### Ejemplo

Una calculadora para un piso de alquiler con tres campos (`precio`, `alquiler` y `gastos`) y dos resultados. La rentabilidad bruta es `alquiler * 12 / precio * 100` y la neta, `(alquiler * 12 - gastos) / precio * 100`. Con los valores de la captura saldrían un 6 % y un **4,8 %**.

![Nueva herramienta en funcionamiento](../img/documentacion/propias/nueva-herramienta.webp)

#### Casos de uso

- Convertir en herramienta una cuenta que repites en una hoja de cálculo
- Aplicar tus propios criterios para valorar una empresa
- Calcular las comisiones exactas de tu bróker

> **Ten en cuenta:** En las fórmulas, los decimales van con punto y los argumentos separados por comas: `max(gasto, 0.5)`. Los porcentajes se muestran tal cual: para ver 4 %, la fórmula debe dar 4. Se guardan para todos los portfolios y entran en las copias de seguridad.
