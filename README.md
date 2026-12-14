# WoD20
System for Foundry Virtual Tabletop implementing a custom version of World of Darkness 20th Anniversay Edition.

El idioma predeterminado de WoD20 es español. Si el navegador ya tiene otro idioma guardado en la configuración de Foundry, se respeta esa elección; se puede cambiar a español desde la configuración del cliente. Los textos propios se traducen con `lang/es.json`; la traducción de los controles nativos depende de los paquetes de idioma disponibles en Foundry.

## Combate por fases (Foundry 13)

Todos los participantes usan el mismo ciclo, cualquiera sea su tipo de personaje:

1. Iniciar el combate y tirar iniciativa individualmente o con los controles del director.
2. Cuando todos los participantes disponibles hayan tirado, pulsar **Comenzar declaraciones**.
3. Declarar de menor a mayor prioridad. Solo el participante actual muestra un campo de intención editable para su Owner o el director. Es opcional, sin texto de guía ni botón: se guarda automáticamente tras una breve pausa al escribir o al salir del campo. Borrar el texto guarda una intención vacía. El director avanza al siguiente participante; para corregir una declaración anterior puede retroceder hasta ella.
4. Tras la última declaración comienza la resolución en orden inverso. El mismo control avanza las acciones.
5. Tras la última acción comienza una nueva ronda: se vacían las declaraciones activas y el sistema tira automáticamente la iniciativa de todos los participantes disponibles. El director pulsa **Comenzar declaraciones** para continuar. La primera ronda conserva las tiradas manuales.

La prioridad se determina por resultado total, modificador usado en la tirada y desempate aleatorio. El orden aleatorio se guarda una sola vez por ronda. Las iniciativas quedan bloqueadas durante declaración y resolución; para corregirlas se puede retroceder a iniciativa.

El botón de paso anterior permite corregir la fase actual. El de ronda anterior restaura el orden, las iniciativas y las declaraciones de la ronda guardada. Retroceder no deshace daño, recursos gastados ni efectos ya ejecutados.

Los participantes que llegan después de fijar el orden esperan a la siguiente ronda y se incluyen en sus tiradas automáticas. Se respeta la opción de Foundry de omitir derrotados. Las iniciativas no se vuelven a tirar por recargar el panel ni al recuperar una ronda anterior.

Solo el director y quienes tengan permiso Owner pueden escribir declaraciones; el Owner lo hace durante el turno de declaración de su participante. El panel muestra el texto guardado únicamente al director y a quienes tengan permiso Observer u Owner sobre ese participante. Los permisos None y Limited no permiten leerlo. Un participante marcado como oculto en el seguimiento sigue mostrándose solo al director y a sus propietarios. No depende de tener seleccionado el token ni de la línea de visión del mapa. Los borradores sin guardar permanecen locales. Las fases las avanza el director.

La restricción de lectura se aplica al panel: los textos se almacenan en flags sincronizados por Foundry, por lo que no constituye privacidad frente al acceso mediante consola o módulos.

El estado se guarda en flags `WoD20` de Combat y Combatant. La declaración usa un cursor independiente y mantiene el turno nativo vacío; los eventos de acción y de regiones se emiten durante la resolución. Cada ronda avanza el tiempo una sola vez. La integración está dirigida a Foundry 13; no se verificó en 11/12 ni con módulos que sustituyen el seguimiento de combate.

## Pruebas

No requieren instalar dependencias (Node 18 o posterior):

```powershell
node --test tests/combat-rules.test.mjs tests/combat.test.mjs tests/combat-tracker.test.mjs
```

Opcionalmente, se puede ejecutar la misma batería usando la clase Combat y Handlebars de una instalación local de Foundry 13. El almacenamiento y los usuarios siguen simulados; no se modifica ningún mundo:

```powershell
$env:WOD20_FOUNDRY_APP = 'RUTA_A_FOUNDRY/resources/app'
node --test tests/combat-rules.test.mjs tests/combat.test.mjs tests/combat-tracker.test.mjs
```

Para la comprobación manual, recargar Foundry y usar un encuentro de prueba con tres participantes. Verificar ambas fases, un empate de total con distinto modificador, un empate completo, una intención vacía y una escrita. Repetir con un jugador conectado, recargar durante una declaración y completar dos rondas. Comprobar también el retroceso, un participante oculto, uno derrotado y la eliminación del participante actual.
