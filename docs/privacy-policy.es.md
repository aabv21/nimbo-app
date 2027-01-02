<!-- Draft, not legal advice until a lawyer reviews it. `pnpm policy:check` lists the placeholders the owner fills before publishing. -->

# Política de privacidad de Nimbo

[English](https://aabv21.github.io/nimbo-privacy/) · Español · [Português](https://aabv21.github.io/nimbo-privacy/pt/)

Versión 2026-12-27 · Última actualización 2026-12-27

<a id="summary"></a>
## En resumen

Nimbo es un diario de salud con un acompañante de IA opcional. Tú eliges qué seguir: migraña, salud del cerebro, el registro de cuidado, cuidar de alguien, o más de una cosa. Para la migraña registra tus crisis, tus medicamentos y tus check-ins diarios, te los muestra y describe patrones en ellos. Para la salud del cerebro registra algunos hábitos diarios y suma tu semana. En el registro de cuidado, las personas de confianza a las que se lo permites anotan los momentos difíciles que vives, llenan una hoja breve de cada día y, contigo, llevan una lista de tus medicamentos y anotan si cada uno se dio, y tú y ellas ven lo que se repite y un resumen de una página para llevar a la consulta. Si cuidas de alguien, cuidar de alguien te da una breve revisión semanal de cómo estás, que solo ves tú. Nimbo no es un dispositivo médico: no diagnostica, no trata ni previene ninguna enfermedad, y no reemplaza a un profesional de la salud.

Esta página es el aviso de privacidad de Nimbo: explica qué datos recoge, para qué, dónde se guardan, quién los procesa, cuánto tiempo se conservan y cómo ejerces tus derechos. En resumen:

- Lo que registras en Nimbo son datos de salud. Nimbo lo guarda solo con tu consentimiento específico.
- El acompañante de IA es una segunda elección, aparte. Sin ella, nada va a un servicio de IA.
- Tus datos nunca se venden, nunca se usan para publicidad y nunca se analizan para otros. Nimbo no tiene anuncios, ni analítica, ni rastreo.
- Puedes exportar tus datos o eliminar tu cuenta desde la app en cualquier momento, o por correo.

Las preguntas van a [hello.aabv21@gmail.com](mailto:hello.aabv21@gmail.com).

<a id="controller"></a>
## Quién es responsable

El responsable de tus datos es Andres Buelvas, Colombia, quien desarrolla y opera Nimbo. Contacto: [hello.aabv21@gmail.com](mailto:hello.aabv21@gmail.com), que es también el medio para recibir notificaciones y solicitudes sobre tus datos.

El encargado de protección de datos (en Brasil, el “encarregado”) es Andres Buelvas, en la misma dirección.

Nimbo se ofrece en los países de América Latina que indica su ficha en la tienda, Brasil incluido. No se ofrece en el Espacio Económico Europeo, el Reino Unido ni Suiza.

Nimbo es para personas adultas. Antes de crear una cuenta confirmas que tienes 18 años o más. Nimbo no recoge a sabiendas datos de menores de 18 años; si una cuenta resulta ser de un menor, se elimina.

<a id="health-data-consent"></a>
## Tus datos de salud y tu consentimiento

> **Lo que registras en Nimbo son datos de salud, una categoría sensible de datos personales.** Eso incluye tus crisis, tus medicamentos y dosis, tus check-ins (sueño, estrés, agua, cafeína, alcohol, comidas, pantallas y período), tus desencadenantes y notas, las respuestas de la configuración inicial sobre tus desencadenantes y prioridades, las notas de Nimbo sobre ti, las señales calculadas a partir de tus registros, tus días de hábitos (actividad física, tiempo con otras personas, lectura o aprendizaje, alcohol y tabaco), los momentos difíciles y las hojas del día que las personas que autorizas escriben en tu registro de cuidado, su lista de medicamentos y si cada medicamento se dio, tus respuestas a la revisión semanal si cuidas de alguien y, si lo respondes, si un familiar cercano tuvo migraña o demencia.
>
> **Nimbo los guarda solo con tu consentimiento específico y expreso**, que das en la pantalla “Antes de empezar” al marcar “Acepto que Nimbo guarde lo que registro sobre mi salud (episodios, medicamentos, hábitos y check-ins) y lo que las personas que yo autorice escriban en mi registro, que son datos de salud, en servidores en Estados Unidos, para mostrármelo y encontrar patrones.” Nimbo los usa solo para llevar tu diario, mostrártelo, calcular tus patrones y señales, avisarte del uso excesivo de medicamentos y recordarte tu medicamento preventivo.
>
> **El acompañante de IA es un segundo consentimiento, aparte**, en la pantalla “La IA de Nimbo y tus datos de salud”. Sin él, ninguno de tus datos va a un servicio de IA.
>
> **Qué significa decir que no.** Nimbo no puede llevar un diario sin guardarlo, así que sin el primer consentimiento no hay cuenta. Sin el segundo, Nimbo sigue siendo un registro completo, sin la pestaña Nimbo ni el dictado.
>
> **Cómo retirarlo.** Apaga “Usar la IA de Nimbo” en Perfil para detener al instante todo procesamiento con IA. Eliminar tu cuenta retira el primer consentimiento y borra tus datos.

Tus datos de salud nunca se venden, nunca se usan para publicidad ni minería de datos y nunca se comparten para obtener una ventaja económica.

<a id="what-we-collect"></a>
## Qué datos recoge Nimbo y para qué

Nimbo recoge solo lo que cada función necesita. Estas son las finalidades necesarias para darte el servicio; Nimbo no usa tus datos para ninguna finalidad secundaria, como publicidad o mercadotecnia. Para cada tipo de dato, qué es, cómo se recoge, para qué y si es obligatorio:

- **Tu cuenta.** Tu correo electrónico y una contraseña, que Supabase Auth guarda solo como hash. Si entras con Google, o con Apple en un iPhone, Nimbo recibe el token de identidad que ese servicio emite para ti, con tu correo. Sirve para iniciar sesión. Obligatorio.
- **Tus ajustes.** Tu idioma, tu zona horaria, la apariencia, el movimiento reducido, el horario y la cantidad diaria de avisos, si la pantalla bloqueada muestra detalles, y tus respuestas de la configuración inicial (tu prioridad, los desencadenantes que ya conoces y si registras tu período). Sirven para que la app funcione en tu idioma y tu hora, y para elegir el momento de las señales. Tú eliges cada uno.
- **Tu zona aproximada, solo si lo permites.** Durante la configuración, y después solo cuando tocas “Usar mi zona ahora” en Perfil, Nimbo puede leer tu ubicación una vez, con el permiso “mientras usas la app”, y la guarda redondeada a un decimal (una celda de unos 11 km de lado). Nunca guarda tu posición exacta, y en Android la app no puede pedir la ubicación precisa. Sirve solo para la señal de presión atmosférica. Opcional. Puedes borrarla en Perfil cuando quieras, y si dejas de seguir la migraña, Nimbo la borra.
- **Tus crisis.** Cuándo empezó y terminó cada una, la intensidad de 0 a 10, dónde dolió, tus síntomas y desencadenantes, lo que probaste, lo que ayudó y lo que no, tus notas (hasta 2000 caracteres), si la registraste tocando, por voz o en el chat, y cuándo respondiste la revisión del día siguiente. Las escribes o tocas tú. Sirven para tu diario, el Historial, los patrones y el aviso de uso excesivo.
- **Tus medicamentos y dosis.** El nombre de cada medicamento, si es agudo o preventivo, su forma y su clase, el texto de dosis que escribes, el tiempo mínimo entre dosis, su horario y si lo archivaste; y de cada dosis, la hora, la crisis a la que pertenece y si ayudó. Sirven para tu botiquín, el aviso de uso excesivo, tus patrones y los recordatorios del preventivo.
- **Tus check-ins diarios.** La franja y la calidad de tu sueño, tu nivel de estrés, y si tomaste poca agua, tomaste cafeína de más, bebiste alcohol, te saltaste una comida, tuviste un día de muchas pantallas o empezó tu período. Los tocas tú. Sirven para tu diario y las señales.
- **Lo que sigues.** Si sigues migraña, salud del cerebro, el registro de cuidado, cuidar de alguien o más de una cosa, y cuándo elegiste por primera vez. Sirve para mostrarte solo las pantallas de lo que sigues. Obligatorio: eliges al menos una.
- **Tus días de hábitos, si sigues salud del cerebro.** Por cada día que registras: los minutos de actividad física, si fue intensa, y si viste o hablaste con alguien, leíste, aprendiste o jugaste algo, bebiste alcohol o fumaste. Los tocas tú. Sirven solo para mostrarte el día y sumar tu semana. Nunca se envían a la IA, y Nimbo no calcula con ellos ningún puntaje, riesgo ni predicción.
- **Tus antecedentes familiares, solo si respondes.** Si tu padre, tu madre, un hermano o una hermana tuvieron migraña o demencia: sí, no o “no lo sé”. Sirven solo para mostrártelo, para poner primero la parte familiar de la página de evidencia y para tu exportación, pensada para tu médico. No cambian ningún número, patrón ni señal, y nunca se envían a la IA. Nimbo nunca pregunta por genes ni por resultados de pruebas. Opcional, y puedes borrarlo.
- **Señales.** Razones breves que calcula el código de Nimbo a partir de tus propios registros y, si diste tu zona, del pronóstico de presión: por ejemplo una crisis larga, muchos días con medicamento en un mes o una noche corta. Son razones tomadas de tus registros, nunca predicciones, riesgos ni porcentajes.
- **El acompañante de IA, solo con tu consentimiento de IA.** Lo que recibe se describe en la sección siguiente, [La IA de Nimbo](#ai). El servidor guarda solo las notas breves de Nimbo sobre ti.
- **Tu voz, solo con la IA encendida y solo mientras mantienes presionado el micrófono.** Ver [La IA de Nimbo](#ai). Nimbo nunca graba ni guarda audio.
- **Avisos, solo si los permites.** El token de notificaciones de tu teléfono (la dirección a la que entregan los servicios de notificaciones), el tipo de teléfono (iPhone o Android), cuándo se registró por última vez y una huella de un código aleatorio creado en tu teléfono, para que solo ese teléfono pueda registrar o quitar su token. Si otra cuenta ya tiene el token de tu teléfono, Nimbo comprueba que tu teléfono lo recibe con un código de un solo uso enviado como notificación silenciosa; para esa comprobación el servidor guarda el token, tu cuenta y huellas del código hasta 2 horas. Para confirmar la entrega, el servidor guarda el número de recibo y el token de cada aviso durante 2 días.
- **Personas de confianza, solo si invitas a alguien.** Puedes dejar que una persona que tú eliges vea tu registro y, si sigues el registro de cuidado, que también escriba en él. Nimbo guarda cómo la llamas, el nombre con el que te ve, qué puede hacer (solo ver, o ver y anotar en tu registro de cuidado), una huella del código de un solo uso hasta que se usa, cuándo la invitaste, cuándo aceptó y cuándo miró por última vez, y una línea por cada día en que miró. Ella ve un resumen: tus crisis (cuándo, cuánto duraron y su intensidad), tus medicamentos por su nombre con cuántos días de este mes tomaste cada uno, tus check-ins de las últimas dos semanas (sueño y estrés), tus días de hábitos de esta semana (movimiento, tiempo con gente, lectura o aprendizaje) los momentos difíciles de tu registro de cuidado con lo que se repite en ellos, sus hojas del día, y su lista de medicamentos con la dosis que esté escrita allí y si cada medicamento se dio, con el resumen de cuidado que se cuenta a partir de esas tres cosas, y solo de lo que sigues. Nunca ve tus notas, la dosis que escribiste en tu botiquín, tus desencadenantes, el alcohol ni el tabaco, tu zona horaria, tu conversación con la IA, las notas de Nimbo sobre ti, tu zona, tu correo ni quiénes son tus otras personas de confianza. El consentimiento de cada lado se guarda con la versión de su texto: la primera (2026-12-11) cubre ver tu registro; la segunda (2026-12-12) suma el registro de cuidado y, si lo eliges, escribir en él; la tercera (2026-12-27) suma la hoja del día del registro de cuidado, su lista de medicamentos con la dosis que esté escrita allí y si cada medicamento se dio. Una persona que invitaste con un texto anterior ve y anota solo lo que ese texto cubría hasta que confirmes para ella el texto nuevo, y una persona que anota acepta el texto nuevo antes de su primera hoja del día o de su primera anotación sobre tus medicamentos. En Perfil puedes cambiar cuando quieras lo que puede hacer o quitarle el acceso, y el cambio vale desde ese momento. Compartir es tu propia decisión; no es un documento legal y no le da a nadie autoridad sobre tus decisiones.
- **Tu registro de cuidado, solo si lo sigues.** Los momentos difíciles que anotan en tu registro las personas a las que permites escribir: el día y la parte del día (nunca una hora), qué pasó, cuánto te afectó y, si lo añaden, qué venía justo antes, qué ayudó, cuánto duró y una nota breve de hasta 280 caracteres. La nota es texto libre sobre ti, escrito por otra persona; la app le pide anotar solo lo que vio y no nombrar a otras personas. Nimbo guarda también el nombre que le diste a la persona que escribió cada momento. Tú ves todos los momentos y puedes borrar cualquiera; una persona de confianza ve los mismos momentos sin los nombres de las demás, y puede borrar los que ella escribió mientras tenga acceso. Nimbo cuenta lo que se repite (por ejemplo, “Tarde: 9 de 20”), nunca una causa, un riesgo ni un porcentaje, y nada se envía a la IA. Si una persona deja el acceso, se lo quitas o elimina su cuenta, lo que escribió queda en tu registro con el nombre que le diste, sin ningún vínculo con ella. Una persona puede anotar como máximo 30 momentos al día.
- **La hoja del día de tu registro de cuidado.** Una hoja por cada día, que llenan las personas a las que permites escribir: cómo dormiste la noche anterior, si comiste y si tomaste líquidos (cada una con una de tres respuestas), si hubo señales de dolor, si te caíste y, si fue así, si te golpeaste la cabeza. Todas las respuestas son opcionales y no hay texto libre. Una persona llena o corrige solo tu día de hoy y los seis anteriores. La hoja es un trabajo compartido: otra persona que puede escribir puede corregirla, y Nimbo guarda el nombre que le diste a la persona que la guardó por última vez. Tú ves todas las hojas con ese nombre y puedes borrar cualquiera, sea cual sea su fecha. Una persona de confianza cuyo acceso cubre la hoja del día ve las respuestas y nunca quién las llenó, y una que puede escribir puede borrar una hoja de esos siete días. Si una persona responde que te golpeaste la cabeza, la app le muestra cuándo buscar ayuda urgente; no avisa a nadie más. No se calcula nada a partir de una hoja, salvo los conteos del resumen de cuidado (más abajo), y nada se envía a la IA. Si una persona deja el acceso, se lo quitas o elimina su cuenta, las hojas que llenó quedan en tu registro con el nombre que le diste, sin ningún vínculo con ella. Una persona puede guardar una hoja como máximo 200 veces al día.
- **La lista de medicamentos de tu registro de cuidado.** Una lista de tus medicamentos, que llevan tú y las personas a las que permites escribir: de cada uno su nombre, la dosis como está en la receta si alguien la escribe, desde qué mes lo tomas y, si se retiró de la lista, el día en que se retiró. El nombre y la dosis son texto libre breve, de hasta 60 caracteres cada uno. Nimbo guarda también el nombre que le diste a la persona que guardó cada medicamento por última vez. Una persona que puede escribir también responde, para un medicamento de la lista, un día y una parte del día (nunca una hora), si se dio, no se dio o no lo quisiste. Hay una respuesta para cada caso, una posterior la reemplaza, y Nimbo guarda el nombre que le diste a la persona que respondió por última vez. Una persona responde o corrige solo tu día de hoy y los seis anteriores. La lista y las respuestas son un trabajo compartido: tú y cualquier persona que puede escribir pueden cambiar o retirar un medicamento de la lista, y otra persona que puede escribir puede corregir una respuesta. Retirar un medicamento lo saca de la lista y lo conserva con lo que se respondió sobre él. Solo tú borras un medicamento de la lista, y todo lo que se respondió sobre él se borra con él. Tú ves todas las respuestas con ese nombre y puedes borrar cualquiera, sea cual sea su fecha, y una persona que puede escribir puede borrar una de esos siete días. Una persona de confianza cuyo acceso cubre la hoja del día ve la lista y las respuestas, y nunca quién las guardó. La lista es un registro de lo que se escribió: Nimbo no pone horarios ni envía recordatorios a partir de ella, y nunca dice qué dar ni cuánto. No se calcula nada a partir de ella, salvo los conteos del resumen de cuidado (más abajo), no avisa a nadie y nada se envía a la IA. Si una persona deja el acceso, se lo quitas o elimina su cuenta, los medicamentos que guardó y las respuestas que dio quedan en tu registro con el nombre que le diste, sin ningún vínculo con ella. La lista admite hasta 30 medicamentos a la vez, sin contar los retirados, y tu registro conserva hasta 200 en total con los retirados. Guardar un medicamento o una respuesta cuenta dentro de los mismos 200 guardados al día que una hoja del día.
- **El resumen de cuidado.** Una página con conteos de lo que se anotó en tu registro de cuidado en los últimos 30 o 90 días: cuántos momentos difíciles hubo, de qué tipos, en qué partes del día, qué venía justo antes y qué se anotó que ayudó, y cuántos te afectaron mucho; cuántos días tienen hoja del día y cuántas veces se dio cada respuesta; y, por cada medicamento que estuvo en la lista en esos días, cuántas veces se dio, no se dio o no lo quisiste. Solo tiene conteos: ningún porcentaje, ninguna causa, ninguna nota ni el nombre de quién anotó cada cosa, y dice que no es un diagnóstico. Lo cuenta tu teléfono con los registros que acaba de leer; los servidores de Nimbo no guardan ningún resumen. Tú lo ves en tu registro de cuidado, y una persona de confianza cuyo acceso cubre la hoja del día ve la misma página en su pantalla, donde no se guarda y desde donde la app no le permite compartirla, guardarla ni imprimirla. Puedes compartirlo como archivo PDF: el archivo se hace en tu teléfono solo cuando eliges compartirlo, no lleva tu nombre, va solo adonde tú lo envíes y Nimbo nunca lo recibe. Se queda en el almacenamiento temporal de la app en tu teléfono: en un iPhone, hasta que se cierra el menú de compartir, y en un teléfono Android, hasta que abras el resumen de nuevo, cierres sesión o elimines tu cuenta. Nada de él se envía a la IA.
- **Tu revisión semanal, solo si sigues cuidar de alguien.** Una vez por semana, cuatro respuestas sobre tu propia semana, no sobre la persona a la que cuidas: si dormiste mal, te quedaste sin tiempo para ti, te sentiste desbordado o desbordada, o dejaste de lado tu propia salud, cada una “No”, “A veces” o “Seguido”. Las tocas tú. Sirven solo para mostrarte la semana; Nimbo no calcula con ellas ningún puntaje, nivel ni predicción y nunca las envía a la IA. Nadie más las ve: ni la persona a la que cuidas, ni las personas con quienes compartes tu registro, ni nadie cuyo registro ayudas a llevar. Se guardan en tu teléfono y en el servidor como tus demás registros, están en tu exportación y se borran al eliminar tu cuenta. La página de personas que pueden ayudar abre en tu navegador un sitio web externo, un directorio internacional de asociaciones, y Nimbo no le envía nada.
- **Registros compartidos contigo, solo si aceptas un código.** Si alguien te invita, Nimbo guarda que aceptaste y los días en que miraste, que esa persona ve. Su registro se te muestra mientras tienes conexión y nunca se guarda en tu teléfono. El resumen de cuidado de su registro se muestra solo en tu pantalla: la app no te da ningún archivo de él. Son sus datos: no los copies ni los muestres a nadie sin que te lo pida. Si te deja escribir en su registro de cuidado, lo que anotas pasa a ser parte de su registro: no se guarda en tu teléfono, ni siquiera como borrador, queda en su registro aunque dejes el acceso o elimines tu cuenta, y no está en tu propia exportación. La hoja del día y la lista de medicamentos son un trabajo compartido: otra persona con acceso puede corregir lo que llenaste, cambiar o retirar un medicamento que guardaste y corregir lo que respondiste sobre uno.
- **Conteos de uso.** Cuántos mensajes al acompañante, revisiones de seguridad, mensajes dictados y exportaciones de datos usaste cada día, cuántos códigos de invitación erróneos escribiste, y cuántos momentos anotaste en el registro de cuidado de otra persona y cuántas veces guardaste una hoja del día, un medicamento de la lista o una respuesta sobre uno en un registro de cuidado, el tuyo o el de otra persona (una sola cuenta para los tres), para aplicar los límites diarios.
- **Registros de consentimiento.** Qué versión de esta política, del texto de la IA y de cada texto para compartir aceptaste, rechazaste o retiraste, cuándo y en qué idioma, para probar tu consentimiento como exige la ley.
- **Estado premium.** Si tienes acceso premium, por una compra o por una concesión del responsable, y hasta cuándo.
- **La comprobación de que eres una persona.** Cuando creas una cuenta, inicias sesión con contraseña o pides un código por correo, Cloudflare Turnstile comprueba que la solicitud viene de una persona y no de un programa. Normalmente no ves nada; a veces te pide tocar una casilla. Cloudflare recibe tu dirección IP y detalles técnicos del componente de navegador de tu teléfono. Nunca recibe tu correo, tu contraseña ni nada de lo que registras. Nimbo no guarda nada de eso. Es obligatoria para esos pasos; iniciar sesión con Google o Apple no la usa.

El propio teléfono programa los recordatorios de tu medicamento preventivo. Un recordatorio muestra “Tienes una nota de Nimbo” salvo que actives los detalles en la pantalla bloqueada, y nada de él llega a un servidor.

Lo que Nimbo no recoge: tu ubicación exacta, tus contactos, tus fotos, identificadores de publicidad ni ningún dato mediante herramientas de analítica o rastreo. Nimbo no tiene anuncios, ni analítica, ni rastreo, y nunca vende tus datos.

### Bases legales

Nimbo se apoya en estas bases legales:

- **Tu consentimiento específico** (LGPD art. 11 I): tus datos de salud y su almacenamiento en Estados Unidos y, aparte, el acompañante de IA y su transferencia al exterior, y cada persona de confianza a la que invitas a ver tu registro o a escribir en él.
- **Tu consentimiento** (art. 7 I): tu zona aproximada y los avisos.
- **Prestar el servicio que pides** (art. 7 V): tu cuenta, el inicio de sesión y sus correos, tus ajustes y tu estado premium.
- **El interés legítimo en un servicio seguro** (art. 7 IX): las comprobaciones de propiedad del token, los recibos de avisos, los conteos de uso, los registros de seguridad del inicio de sesión y la comprobación de que eres una persona.
- **Una obligación legal** (art. 7 II y art. 8 §2): los registros de consentimiento, que prueban tu consentimiento.

<a id="ai"></a>
## La IA de Nimbo

El acompañante de IA funciona solo si dices que sí en la pantalla “La IA de Nimbo y tus datos de salud”, y puedes apagarlo en Perfil cuando quieras. Apagado, nada va a un servicio de IA. Si este texto cambia, la IA queda apagada en tu teléfono hasta que leas la nueva versión y respondas de nuevo.

Cuando envías un mensaje, tu teléfono envía al servidor de Nimbo los turnos recientes de la conversación (hasta 12 mensajes cortos), el idioma de la app, tu fecha local y tu zona horaria, y si escribiste o dictaste. Para responder, el servidor puede leer datos de tus registros (fechas, intensidad, síntomas, desencadenantes, medicamentos, tus patrones y señales) y las notas de Nimbo sobre ti. Los envía a dos servicios, desde el servidor, nunca directamente desde tu teléfono:

- **Anthropic.** Claude escribe las respuestas. Cuando TypeSafe no está disponible, Claude también hace la revisión de seguridad.
- **TypeSafe.** Jev revisa tus mensajes recientes y el borrador de respuesta en busca de señales de alarma y consejos inseguros, junto con los datos de tus registros en los que se basó la respuesta.

Estos servicios nunca reciben tu nombre, tu correo, el id de tu cuenta, tu ubicación ni los ids de tus registros.

La conversación se guarda solo en tu teléfono, que conserva los últimos 200 mensajes. El servidor guarda solo las notas breves de Nimbo, las que ves en Perfil → “Lo que sé de ti”, donde puedes borrar cualquiera. Esas notas se quedan si apagas la IA, y puedes borrarlas ahí.

Las palabras de señal de alarma también se revisan en tu teléfono, en todos los idiomas y con la IA apagada. Si una coincide, Nimbo te muestra cómo pedir ayuda urgente y no envía nada.

El dictado usa el reconocedor de voz de tu propio teléfono. En un iPhone funciona por completo en el teléfono. En Android funciona en el teléfono cuando el paquete sin conexión del idioma está instalado; si no, el reconocedor predeterminado del teléfono, por lo general el de Google, puede recibir el audio para transcribirlo bajo sus propios términos. Solo las palabras resultantes llegan a Nimbo. Las respuestas habladas usan las voces de tu propio teléfono.

Anthropic y TypeSafe procesan estos datos en Estados Unidos. Ver [Transferencias internacionales](#transfers).

<a id="where-it-is-kept"></a>
## Dónde se guardan tus datos

Tu cuenta y tus registros se guardan en un proyecto de Supabase en Estados Unidos (Virginia del Norte). Cada fila pertenece a tu cuenta, y las reglas de seguridad de la base de datos permiten que solo tu cuenta, con la sesión iniciada, la lea. La app se comunica con el servidor por conexiones cifradas, y el proveedor de alojamiento cifra los datos guardados.

Tu teléfono guarda una copia de tu diario para que Nimbo funcione sin conexión, los cambios aún no enviados, la conversación con el acompañante y pequeñas cachés. Un resumen de cuidado que compartes como PDF es un archivo en el almacenamiento temporal de la app en tu teléfono, y nunca se envía al servidor. Las copias de seguridad de Android de los datos de Nimbo están desactivadas.

Nimbo no guarda copias de seguridad propias, aparte de las del proveedor de alojamiento.

<a id="processors"></a>
## Quién procesa tus datos

Estos servicios procesan datos por encargo de Nimbo, cada uno solo para la finalidad indicada y bajo términos que les exigen protegerlos. Nimbo llama a los servicios de IA y al servicio del clima desde su servidor, nunca desde tu teléfono.

| Destinatario | Qué recibe | Para qué | Dónde | Cuánto tiempo lo conserva |
|---|---|---|---|---|
| Supabase | Todo lo que se guarda en el servidor | Alojamiento: la base de datos, el inicio de sesión y las funciones del servidor | Estados Unidos | Hasta que lo borres o elimines tu cuenta |
| Anthropic (Claude) | Con la IA encendida: los turnos de la conversación, datos de tus registros, las notas de Nimbo, el idioma, tu fecha local y tu zona horaria (como diferencia con UTC); el texto de la revisión de seguridad cuando TypeSafe no está disponible | Escribir las respuestas del acompañante; la revisión de seguridad de respaldo | Estados Unidos | Anthropic borra las entradas y salidas en un plazo de 30 días; el contenido que marcan sus sistemas de seguridad puede conservarse hasta 2 años. No entrena sus modelos con estos datos |
| TypeSafe (Jev) | Con la IA encendida: tus mensajes recientes, el borrador de respuesta, los datos de tus registros en los que se basó (como fechas, intensidades, nombres de medicamentos y el texto de la dosis) y el contexto de señales de alarma | Revisar la seguridad de mensajes y respuestas | Estados Unidos | TypeSafe conserva las entradas mientras sea razonablemente necesario para prestar el servicio. No entrena sus modelos con estos datos |
| Open-Meteo | Solo la celda de un decimal de tu zona, desde el servidor de Nimbo, nunca algo que te identifique | El pronóstico de presión atmosférica | Suiza | Sus registros del servidor web durante 90 días |
| Expo (notificaciones) | Con los avisos activados: el token de tu teléfono y el título de cada aviso, más la pantalla que abre; el título es “Tienes una nota de Nimbo” salvo que actives los detalles en la pantalla bloqueada, que añaden el texto de la señal; y, para comprobar que un teléfono recibe su token, un código de un solo uso en una notificación silenciosa | Entregar los avisos y la comprobación del token | Estados Unidos | Mientras sea razonablemente necesario; los recibos de entrega durante 1 día |
| Google (Firebase Cloud Messaging) y Apple (servicio de notificaciones) | El mismo aviso, desde Expo | Entregarlo a un teléfono Android o a un iPhone | Estados Unidos | Según sus propios términos |
| Google (reconocedor de voz, Android) | El audio mientras mantienes presionado el micrófono, cuando falta el paquete sin conexión del idioma | Convertir tu voz en texto | Servidores de Google | Según los términos de Google |
| Google y Apple (inicio de sesión) | Tu identidad de inicio de sesión, si los usas | Iniciar tu sesión | Estados Unidos | Según sus propios términos |
| Cloudflare (Turnstile) | Cuando creas una cuenta, inicias sesión con contraseña o pides un código: tu dirección IP y señales técnicas del componente de navegador de tu teléfono, como su agente de usuario. Nunca tu correo, tu contraseña ni tus registros | Comprobar que quien hace la solicitud es una persona y no un programa | La red de Cloudflare, presente en muchos países | Según el [anexo de privacidad de Turnstile](https://www.cloudflare.com/turnstile-privacy-policy/) de Cloudflare. Cloudflare indica que no usa estas señales para identificar, perfilar ni dirigirse a nadie, y que también las usa para mejorar su detección de bots |
| Brevo | Tu correo y el código de confirmación o de restablecimiento | Enviar los correos de tu cuenta | Donde indiquen sus términos | Sus registros de envío durante {{EMAIL_LOG_RETENTION}} |

Cuando corriges o borras datos, Nimbo pide a los destinatarios que guardan una copia que hagan lo mismo, salvo que sea imposible. Sin venta, sin anuncios, sin analítica: nadie más recibe tus datos.

<a id="transfers"></a>
## Transferencias internacionales

Tu cuenta y tus registros se guardan en Estados Unidos, así que salen de tu país si vives en otro. Estos servicios procesan datos en el exterior:

- **Estados Unidos:** Supabase (todo lo que se guarda en el servidor), Anthropic y TypeSafe (con la IA encendida), Expo y los servicios de notificaciones de Google y Apple (con los avisos activados), y el reconocedor de voz de Google (dictado en Android sin el paquete sin conexión).
- **Suiza:** Open-Meteo, que recibe solo una celda de unos 11 km de lado y nada que te identifique.
- **La red de Cloudflare:** la comprobación de que eres una persona se ejecuta en servidores de Cloudflare, que pueden estar en tu país o en otro.
- El proveedor de correo procesa tu correo donde indiquen sus términos.

Consientes estas transferencias de forma específica, sabiendo que son internacionales: en la pantalla “Antes de empezar” (tus registros se guardan “en servidores en Estados Unidos”), en la pantalla de la IA (“Anthropic y TypeSafe procesan estos datos en Estados Unidos”) y en el paso de los avisos. Cuando un proveedor ofrece garantías contractuales, también se aplican; pide por correo una copia cuando exista.

<a id="retention"></a>
## Cuánto tiempo se conservan tus datos

Nimbo conserva cada tipo de dato solo el tiempo que su finalidad necesita:

- **Tus registros, notas, ajustes y estado premium:** hasta que los borres, donde la app lo permite (crisis, dosis y notas de Nimbo), o elimines tu cuenta. Tu cuenta se conserva hasta que la elimines.
- **El token de notificaciones de tu teléfono:** hasta que cierres sesión en ese teléfono, el token cambie, Expo informe que el teléfono ya no lo acepta o elimines tu cuenta.
- **Registros de consentimiento:** mientras exista tu cuenta, para probar tu consentimiento.
- **Personas de confianza:** mientras dure el acceso. Después de que lo quitas, la persona lo deja o una invitación vence, su línea se guarda 90 días y luego se borra; igual cada día en que miró.
- **Momentos difíciles de tu registro de cuidado:** hasta que los borres o elimines tu cuenta. Un momento que escribió una persona de confianza se queda cuando termina su acceso o elimina su cuenta, sin el vínculo con ella.
- **Hojas del día de tu registro de cuidado:** hasta que las borres o elimines tu cuenta, o hasta que una persona que puede escribir borre una de hoy o de los seis días anteriores. Una hoja que llenó una persona de confianza se queda cuando termina su acceso o elimina su cuenta, sin el vínculo con ella.
- **La lista de medicamentos de tu registro de cuidado y lo que se respondió sobre ella:** un medicamento, retirado o no, hasta que lo borres o elimines tu cuenta; una respuesta, hasta que la borres o elimines tu cuenta, hasta que una persona que puede escribir borre una de hoy o de los seis días anteriores, o hasta que se borre su medicamento. Lo que guardó una persona de confianza se queda cuando termina su acceso o elimina su cuenta, sin el vínculo con ella.
- **Un resumen de cuidado compartido como PDF:** solo en tu teléfono, en el almacenamiento temporal de la app: en un iPhone, hasta que se cierra el menú de compartir, y en un teléfono Android, hasta que abras el resumen de nuevo, cierres sesión o elimines tu cuenta. Nimbo no guarda ninguna copia; la copia que enviaste queda con quien la recibió.
- **Señales:** 30 días. Solo el último aviso de racha tranquila enviado se conserva más, para no enviarlo dos veces.
- **Pronósticos de presión:** 2 días. Se guardan por celda de zona y no están vinculados a ti.
- **Recibos de avisos:** 2 días.
- **Comprobaciones de propiedad del token:** hasta 2 horas.
- **Conteos de uso:** 30 días.
- **Las copias de tu teléfono:** hasta que cierres sesión, elimines tu cuenta o desinstales la app. Los cambios aún no enviados al cerrar sesión se quedan en el teléfono hasta que vuelvas a entrar y se envíen. La conversación se limita a los últimos 200 mensajes.
- **Registros de seguridad del inicio de sesión** (el registro de inicios de sesión del proveedor, con la dirección IP): {{AUTH_LOG_RETENTION}}.

Cada destinatario conserva lo que recibe como indica la tabla de [Quién procesa tus datos](#processors). Copias de seguridad: ver [Dónde se guardan tus datos](#where-it-is-kept).

<a id="your-rights"></a>
## Tus derechos y cómo ejercerlos

Tienes derecho a:

- **Confirmación y acceso:** saber si Nimbo trata tus datos y obtener una copia.
- **Rectificación:** corregir datos incompletos, inexactos o desactualizados.
- **Anonimización, bloqueo o eliminación** de datos innecesarios, excesivos o tratados de forma ilícita.
- **Portabilidad:** obtener tus datos en un archivo estructurado que puedas llevar a otro lugar.
- **Eliminación** de los datos tratados con tu consentimiento.
- **Información** sobre quién recibe tus datos.
- **Información** sobre qué pasa si no das un consentimiento.
- **Revocación** de tu consentimiento en cualquier momento.

En México, esto incluye tus derechos ARCO (acceso, rectificación, cancelación y oposición) y la revocación del consentimiento.

En la app:

- Edita cualquier crisis, medicamento, check-in o día de hábitos, y la revisión semanal de esta semana; borra una crisis o una dosis (para corregir una dosis, bórrala y regístrala de nuevo); archiva un medicamento. Para borrar por completo tus medicamentos, check-ins, días de hábitos y revisiones semanales, elimina tu cuenta o escribe a Nimbo.
- Mira y borra las notas de Nimbo en Perfil → “Lo que sé de ti”.
- Enciende o apaga la IA en Perfil.
- Mira quién puede ver tu registro, qué puede hacer cada persona y cuándo miró por última vez, cámbialo y quítale el acceso en Perfil → “Personas de confianza”. En el mismo lugar puedes dejar de ver un registro compartido contigo.
- Mira y borra cualquier hoja del día, momento difícil o respuesta sobre un medicamento de tu registro de cuidado, y agrega, cambia, retira o borra cualquier medicamento de su lista, con todo lo que se respondió sobre él, y mira el resumen de cuidado y compártelo como PDF (Hoy → la tarjeta del registro de cuidado). Como persona de confianza, borra los momentos que escribiste mientras tengas acceso y, mientras puedas escribir, una hoja del día o una respuesta sobre un medicamento de hoy o de los seis días anteriores.
- **Exportar mis datos** (Perfil → “Tus datos”) te da un archivo JSON con los registros que guarda el servidor: el correo de tu cuenta, cuándo se creó, tu último inicio de sesión y tus métodos de inicio de sesión, tus ajustes (incluidos tu zona aproximada, lo que sigues y tus respuestas sobre antecedentes familiares), crisis, medicamentos, dosis, check-ins, días de hábitos, revisiones semanales, las notas de Nimbo, señales, registros de consentimiento, estado premium, conteos de uso, tus personas de confianza por el nombre que les diste con los días en que miraron, los momentos difíciles de tu registro de cuidado por el nombre que le diste a quien escribió cada uno y sus hojas del día, su lista de medicamentos y lo que se respondió sobre cada medicamento por el nombre que le diste a quien guardó cada cosa por última vez, los registros compartidos contigo por el nombre que eligió su dueño, y tus teléfonos registrados (tipo de teléfono y último registro; nunca el token de notificaciones). La conversación no se incluye: vive solo en tu teléfono.
- **Eliminar mi cuenta** (Perfil → “Tus datos”): ver [Eliminar tu cuenta](#delete-your-account).

Por correo, escribe a [hello.aabv21@gmail.com](mailto:hello.aabv21@gmail.com) desde la dirección de tu cuenta, para que Nimbo compruebe que eres tú. Indica qué derecho quieres ejercer y sobre qué datos. Las solicitudes son gratuitas y se responden en un plazo de 15 días. Por ejemplo, escribe para quitar tu zona aproximada, que la app no muestra después de la configuración.

**Tratamiento automatizado.** Las respuestas del acompañante y las reglas de las señales describen tus propios registros. Nunca toman una decisión sobre ti. Puedes pedir por correo una explicación de cómo surgió una respuesta o una señal, o una revisión humana.

**Reclamos.** Si crees que tus datos se tratan mal, puedes reclamar ante la autoridad de protección de datos de tu país: por ejemplo, la Superintendencia de Industria y Comercio (SIC) en Colombia, la Agencia de Acceso a la Información Pública (AAIP) en Argentina, la autoridad de protección de datos de México, la Agencia de Protección de Datos Personales de Chile cuando esté en funciones, o la Autoridade Nacional de Proteção de Dados (ANPD) en Brasil. También puedes escribir antes a Nimbo, que intentará resolver el problema.

<a id="delete-your-account"></a>
## Eliminar tu cuenta

**En la app:** Perfil → “Tus datos” → “Eliminar mi cuenta”, y luego confirma. Si iniciaste sesión hace más de 10 minutos, Nimbo primero te pide que confirmes que eres tú, con tu contraseña o un código enviado a tu correo (con una cuenta de Google, volviendo a iniciar sesión). Nimbo elimina al instante tu cuenta y cada fila que le pertenece en el servidor. Después borra la copia de tu teléfono (el diario, la cola de cambios, la conversación, las cachés, los recordatorios y cualquier archivo exportado) y cierra tu sesión. Si usaste Iniciar sesión con Apple, también puedes quitar Nimbo en los ajustes de tu Apple ID.

**Sin la app:** escribe a [hello.aabv21@gmail.com](mailto:hello.aabv21@gmail.com) desde la dirección de tu cuenta y pide la eliminación. Tu cuenta y tus datos se eliminan en un plazo de 15 días, y recibes una respuesta cuando esté hecho.

Lo que queda después: lo que recibió cada destinatario, hasta que termine su propia conservación ([Quién procesa tus datos](#processors)); las copias de seguridad, como indica [Dónde se guardan tus datos](#where-it-is-kept); los registros de seguridad del inicio de sesión, como indica [Cuánto tiempo se conservan tus datos](#retention); y los momentos que escribiste, las hojas del día que llenaste, los medicamentos que guardaste y las respuestas que diste sobre ellos en el registro de cuidado de otra persona, que son parte de su registro y se quedan allí sin el vínculo contigo.

<a id="security"></a>
## Seguridad

Nimbo protege tus datos con estas medidas:

- Conexiones cifradas entre la app y el servidor.
- Reglas de la base de datos que permiten que solo tu cuenta, con la sesión iniciada, lea tus filas, y funciones del servidor que comprueban quién llama.
- Cifrado de los datos guardados por parte del proveedor de alojamiento.
- Ningún texto de salud en los registros del servidor, y solo el neutro “Tienes una nota de Nimbo” en la pantalla bloqueada salvo que elijas los detalles.
- Las claves de la IA se quedan en el servidor; el teléfono nunca las tiene.

Si un incidente de seguridad pudiera perjudicarte, Nimbo avisa a la ANPD y a las personas afectadas.

<a id="not-medical-advice"></a>
## No es consejo médico

Nimbo no es un dispositivo médico. Registra y describe lo que anotas; nunca te dice qué tomar ni cuánto, y no diagnostica. Si escribes o dices una señal de alarma, te muestra cómo pedir ayuda urgente y el número de emergencia de tu país. Consulta siempre a un profesional de la salud antes de una decisión médica.

<a id="changes"></a>
## Cambios en esta política

Cada nueva versión tiene una nueva fecha al inicio de esta página. Si un cambio afecta qué recoge Nimbo, para qué, quién lo recibe, adónde va o quién es responsable, la app te muestra que los términos cambiaron y te pide tu consentimiento de nuevo antes de seguir. Un cambio en el texto de la IA la apaga en tu teléfono hasta que respondas de nuevo.

La versión 2026-12-27 es un cambio de ese tipo: suma la hoja del día del registro de cuidado, su lista de medicamentos y si cada medicamento se dio, así que cambia lo que Nimbo recoge y lo que recibe una persona a la que invitas. También describe el resumen de cuidado, que se cuenta a partir de esos registros y no recoge nada nuevo. La app le pide a cada cuenta aceptar los términos de nuevo, y cada consentimiento para compartir tiene un texto nuevo de la misma fecha. El texto de la IA sigue en la versión 2026-12-01.

Las versiones anteriores, cuando las haya, quedan publicadas en https://aabv21.github.io/nimbo-privacy/history/.

<a id="contact"></a>
## Contacto

Para preguntas y solicitudes, escribe a [hello.aabv21@gmail.com](mailto:hello.aabv21@gmail.com). El responsable y el encargado de protección de datos se indican en [Quién es responsable](#controller).
