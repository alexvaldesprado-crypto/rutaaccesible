---
slug: app-reportar-estado
titulo: "Cómo reportar el estado de un estacionamiento en RutaAccesible"
fuente_url: https://rutaaccesible-web.vercel.app
fecha_fuente: 2026-12-19
grupo: app
revisado_el: 2026-12-19
---

# Cómo reportar el estado de un estacionamiento en RutaAccesible

RutaAccesible muestra el estado estimado de los estacionamientos reservados para personas con discapacidad en Santiago Centro, Providencia, Las Condes y Ñuñoa. Ese estado se calcula con los reportes que dejan las mismas personas usuarias, por eso cada reporte ayuda a quien viene después.

## ¿Qué estados puedo reportar en RutaAccesible?

En RutaAccesible se pueden reportar cuatro estados de un estacionamiento reservado. «Libre» significa que el estacionamiento estaba disponible al momento de pasar. «Ocupado» significa que había un vehículo estacionado. «Mal uso» indica que lo ocupa un vehículo sin credencial de discapacidad o que algo bloquea el acceso, como un contenedor o una moto. «No existe» se usa cuando en esa ubicación no hay un estacionamiento reservado, por ejemplo porque se borró la demarcación o el dato del mapa estaba equivocado. Reporta solo lo que viste en el lugar: un reporte equivocado puede hacer que otra persona maneje hasta un estacionamiento que no le sirve.

## ¿Cómo dejo un reporte desde el detalle de un estacionamiento?

En RutaAccesible, el reporte se hace desde la pantalla de detalle. Primero elige un estacionamiento en el mapa o en la lista. En el detalle, bajo «¿Cómo está el estacionamiento ahora?», toca Libre, Ocupado, Mal uso o No existe. La app abre un diálogo de confirmación que repite el estacionamiento y el estado elegido; el reporte solo se envía si tocas «Confirmar». Si tocas «Cancelar» o presionas Escape, no se envía nada. Al confirmar, aparece el mensaje «Gracias: tu reporte quedó registrado» y el estado del detalle se actualiza. No necesitas crear una cuenta: la primera vez que reportas, la app crea una sesión anónima en tu teléfono.

## ¿Cuánto dura un reporte y cómo se calcula el estado estimado?

En RutaAccesible, cada reporte vale durante 45 minutos; después deja de contar. El estado estimado de un estacionamiento es el del reporte vigente más reciente, por ejemplo «Libre probable» u «Ocupado reportado», junto con cuánto tiempo pasó desde ese reporte. Para marcar un estacionamiento como «Posiblemente no existe» se necesitan al menos dos reportes vigentes de «No existe»: un reporte aislado no basta, para evitar errores. Si no hay reportes vigentes, el estado es «Sin datos recientes». El estado es una estimación basada en reportes, no una garantía: un estacionamiento reportado libre hace 30 minutos puede estar ocupado cuando llegues.

## ¿Hay límites para reportar?

RutaAccesible permite hasta 10 reportes por hora por persona, para proteger los datos de abusos. Si se supera ese límite, la app muestra «Llegaste al máximo de reportes por hora» y se puede volver a reportar más tarde. Si el envío falla por la conexión, puedes tocar «Confirmar» otra vez sin miedo: la app reconoce el reintento y no duplica el reporte. Los reportes no guardan tu ubicación, tu nombre ni otros datos personales: solo qué estacionamiento, qué estado, cuándo y un identificador anónimo de la sesión.

## ¿Puedo reportar a través del asistente?

En RutaAccesible también se le puede pedir al asistente que reporte un estacionamiento, por voz o por texto. El asistente nunca guarda el reporte por su cuenta: propone el reporte y muestra una tarjeta con el estacionamiento y el estado, y el reporte solo se registra cuando la persona toca «Confirmar» en esa tarjeta. Si no confirmas en 5 minutos, la propuesta vence y no se guarda nada.

## Fuentes

- RutaAccesible, aplicación en producción: https://rutaaccesible-web.vercel.app (consultada el 19-dic-2026).
- Especificación del proyecto, `spec.md` §4.2, §6 y §7 (repositorio del proyecto).
