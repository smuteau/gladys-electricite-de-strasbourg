# Électricité de Strasbourg

Las ofertas verdes a precio fijo de ÉS (Électricité de Strasbourg) para la supervisión de energía de
Gladys: Base, Horas valle y las opciones Week-end, con o sin la opción 100 % regional. Y la opción EJP de la tarifa regulada, con los días EJP de ÉS.

## Qué hace la integración

Añade ocho plantillas de contrato al asistente de contratos de Gladys y proporciona a Gladys los
festivos nacionales franceses que necesitan las opciones Week-end, y los días EJP de ÉS que necesita la
opción EJP. Después Gladys calcula por sí solo el
coste de su consumo, a partir del contador que ya sigue (Linky, TIC, pinza amperimétrica…).

La integración no se conecta a su área de cliente de ÉS y no hay ninguna credencial que introducir. Solo
va a Internet para la opción EJP: lee los días EJP en el sitio público [ejp.es.fr](https://ejp.es.fr/),
y solo si tiene un contrato EJP.

## Los contratos

| Plantilla en Gladys                                         | Contrato ÉS                                 | Precios del kWh    |
| ----------------------------------------------------------- | ------------------------------------------- | ------------------ |
| ÉS Verde precio fijo 1 año – Base                           | Offre verte à prix fixe 1 an                | Los de su contrato |
| ÉS Verde precio fijo 1 año – Horas valle                    | Offre verte à prix fixe 1 an                | Los de su contrato |
| ÉS Verde precio fijo 1 año – Fin de semana                  | Offre verte, opción Week-end Base           | Los de su contrato |
| ÉS Verde precio fijo 1 año – Fin de semana + Horas valle    | Offre verte, Week-end et Heures Creuses     | Los de su contrato |
| ÉS Verde 100 % regional 1 año – Base                        | Offre électricité verte 100 % régionale     | Los de su contrato |
| ÉS Verde 100 % regional 1 año – Horas valle                 | Offre électricité verte 100 % régionale     | Los de su contrato |
| ÉS Verde 100 % regional 1 año – Fin de semana               | 100 % régionale, opción Week-end Base       | Los de su contrato |
| ÉS Verde 100 % regional 1 año – Fin de semana + Horas valle | 100 % régionale, Week-end et Heures Creuses | Los de su contrato |
| ÉS Tarifa regulada – EJP                                    | Tarif réglementé, option EJP                | Tabla vigente      |

El nombre de su contrato y su opción figuran en el anverso de su factura de ÉS, apartado «option
tarifaire».

**¿Tiene el Tarif Bleu regulado en Base, Horas valle o Tempo?** Esas opciones no están en esta
integración: elija las plantillas «Électricité de Strasbourg» del catálogo comunitario de Gladys, en el
mismo asistente. Existen para cada potencia, con el historial de precios. Solo la opción EJP está aquí,
porque el catálogo no puede proporcionar los días EJP.

Las ofertas para profesionales no están cubiertas.

## Crear un contrato

1. Abra **Integraciones → Supervisión de energía → Contratos** y cree un contrato para su contador.
2. Elija la plantilla «ÉS» que corresponde a su factura.
3. Revise los valores propuestos:
   - **Abono mensual**: prerrellenado para 6 kVA (9 kVA para la EJP). La tabla por
     potencia se recuerda bajo el campo: introduzca el importe de la suya.
   - **Horas valle**: las de su contador, fijadas por Strasbourg Électricité Réseaux (8 horas al día, a
     menudo de 22 a 6 h). Figuran en su factura.
   - **Precios del kWh**: estas ofertas tienen un precio fijo durante un año
     desde su contratación. Los campos están prerrellenados con la tabla vigente: sustitúyalos por los
     precios de su contrato si son distintos.
4. Elija la fecha de inicio del contrato, consulte la vista previa y guarde.

Todos los precios incluyen impuestos.

En la renovación anual, ÉS le comunica nuevos precios: cree entonces un contrato nuevo en Gladys desde
esa fecha, con esos precios.

## Las opciones Week-end y los festivos

Con las opciones Week-end, el precio reducido se aplica del sábado a las 0 h al domingo a medianoche y
los festivos nacionales. El Viernes Santo y el 26 de diciembre, festivos solo en Alsacia, los factura
ÉS como días laborables: la integración hace lo mismo.

La integración publica estos festivos en el calendario `holidays-fr` de Gladys. Si otra integración ya
proporciona ese calendario, lo conserva y las plantillas ÉS leen sus valores. Compruebe entonces que no
cuente los festivos de Alsacia-Mosela.

## La opción EJP

Con la opción EJP de la tarifa regulada (ya no se ofrece a nuevos clientes), el kWh cuesta más durante
los 22 días EJP que ÉS elige entre el 1 de noviembre y el 31 de marzo, de las 7:00 a la 1:00 del día
siguiente: es la «punta móvil» («pointe mobile»). El resto del tiempo rigen las horas normales. ÉS tiene
su propio calendario EJP, que no es el de EDF.

**Los días EJP.** La integración los lee en [ejp.es.fr](https://ejp.es.fr/). Durante la temporada, ÉS
anuncia allí cada día, a partir de las 16:00, si el día siguiente es un día EJP. La integración comprueba
cada hora durante la temporada, cada 10 minutos a partir de las 16:00 mientras no se ha anunciado el día
siguiente, y una vez al día el resto del año.

**Sus costes pasados.** Gladys puede recalcular sus costes EJP de las temporadas pasadas. Cree un
contrato EJP por periodo de precios, con:

- su fecha de inicio;
- su fecha de fin, la víspera del contrato siguiente (déjela vacía para el contrato en curso): Gladys
  rechaza dos contratos que se solapan en el mismo contador;
- los precios de ese periodo (figuran en sus facturas; la tarifa regulada suele cambiar el 1 de febrero y
  el 1 de agosto).

La integración publica entonces los días EJP desde el inicio de su contrato EJP más antiguo, y Gladys
recalcula los costes. Límites: ejp.es.fr se remonta a 2021, Gladys no acepta días de más de 5 años y solo
recalcula el consumo que ha registrado.

**La señal de su contador.** ÉS factura la señal que recibe su contador: si no llega, el día se cuenta
como normal. Si esa señal llega a Gladys (un módulo tipo Shelly en el contacto EJP, por ejemplo), una
escena puede declarar el día con la acción **«Declarar un día EJP»** de la integración:

1. Disparador: su módulo pasa a 1.
2. Acción: «Declarar un día EJP», día «Hoy», tipo «Día EJP».

El día declarado prevalece sobre ejp.es.fr, en ambos sentidos: declare «Día normal» un día anunciado
como EJP cuya señal no llegó. «Hoy» es el día EJP en curso o el que empieza hoy a las 7:00 (antes de la
1:00 de la madrugada, sigue siendo el de la víspera). Los costes se recalculan.

En la configuración de la integración, **«Leer los días EJP en ejp.es.fr»** está activado por defecto.
Desactivado, solo sus escenas declaran los días; los ya conocidos se conservan.

**Preparar el deslastre.** El disparador **«Día EJP anunciado»** inicia una escena en cuanto ejp.es.fr
anuncia un día EJP, normalmente la víspera hacia las 16:00, una vez al día. La escena puede leer la
fecha, «es mañana», el número de días EJP de la temporada y los días restantes. Al inicio (7:00) y al
final (1:00) de la punta móvil, toma el relevo el disparador de Gladys «Cuando cambia el precio o el tramo
tarifario de un contrato de energía».

**Los precios.** Están prerrellenados con la tabla ÉS vigente. La tarifa regulada suele cambiar el 1 de
febrero y el 1 de agosto: dé entonces una fecha de fin a su contrato EJP, la víspera, y cree un contrato
nuevo en Gladys desde esa fecha, con los nuevos precios.

## Fuentes de los precios

- Ofertas verdes: tablas ÉS del 1 de noviembre de 2026 (INF-1186 e INF-1192).
- Opción EJP: tabla ÉS de la tarifa regulada, opciones en extinción, vigente el 1 de agosto de 2026.

Las tablas vigentes se publican en [particuliers.es.fr](https://particuliers.es.fr/electricite-gaz/electricite/choisir-la-bonne-offre-delectricite).

## Aviso legal

Sitio oficial de ÉS: [www.es.fr](https://www.es.fr/).

Esta integración es un proyecto comunitario independiente. No está publicada, validada ni respaldada
por ÉS Énergies Strasbourg, Électricité de Strasbourg ni el grupo ÉS, y no tiene ningún vínculo
comercial con ellos. Tampoco es un producto oficial de Gladys Assistant.

Los nombres «ÉS», «Électricité de Strasbourg» y «ÉS Énergies Strasbourg», así como el
logotipo de ÉS, son marcas y elementos gráficos que pertenecen a sus respectivos propietarios. Solo se
usan aquí para designar al proveedor y sus contratos, sin intención de sugerir una colaboración. Se
retirarán a la primera solicitud de su titular.

Los precios se han copiado de las tablas publicadas por ÉS, a título informativo y sin garantía de
exactitud ni de actualización. Solo su contrato y sus facturas de ÉS dan fe: los costes que muestra
Gladys son estimaciones.
