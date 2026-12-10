# Guía: crear el proyecto de Supabase del back-office

Supabase es la base de datos del back-office, con el inicio de sesión del equipo. Esta guía se sigue una sola vez y lleva unos 20 minutos. Si un botón de Supabase cambió de nombre, buscá el más parecido.

## Antes de empezar: lo que cuesta
- **Plan Free: US$ 0.** No pide tarjeta. Incluye 2 proyectos, 500 MB de base de datos (alcanza para años de alquileres) y 1 GB para fotos.
- **Se pausa a los 7 días sin uso.** Los datos no se pierden: se reactiva desde el panel con "Restore". Mientras lo usen todos los días, no pasa.
- **No tiene respaldos automáticos.** Haremos una exportación a mano cada semana. El plan Pro (US$ 25 por mes) los trae; por ahora no hace falta.

## 1. Crear la cuenta
1. Entrá a https://supabase.com y tocá **Start your project**.
2. Entrá con la cuenta de Google del local, `sastreria.taya.santalucia@gmail.com`, la misma de Cal.com. Así el proyecto es del local y no de una persona.

## 2. Crear la organización y el proyecto
1. **Organization:** nombre `Sastrería Taya`, tipo *Personal*, plan **Free**.
2. **New project:**
   - **Name:** `sastreria-taya`.
   - **Database password:** tocá *Generate a password* y guardala en un lugar seguro, por ejemplo el gestor de contraseñas de Google. **No me la mandes**: el back-office no la usa.
   - **Region:** *South America (São Paulo)*, la más cercana a Uruguay; las pantallas responden más rápido.
   - Si aparece la casilla **"Automatically expose new tables"** (exponer las tablas nuevas automáticamente), dejala **desmarcada**: los permisos los da nuestro `003_revision.sql`, solo para el equipo con sesión.
   - Dejá el resto como viene y tocá **Create new project**. Tarda uno o dos minutos.

## 3. Cargar el esquema
1. En el menú de la izquierda: **SQL Editor** → **New query**.
2. Abrí `supabase/001_esquema.sql`, copiá todo el contenido, pegalo y tocá **Run**.
3. Tiene que decir *Success. No rows returned*. Si aparece un error en rojo, copiámelo tal cual.
4. Comprobalo en **Table Editor**: tienen que aparecer las tablas (`alquileres`, `clientas`, `prendas`, `pruebas`…), cada una con el candado de Row Level Security activado.

## 4. Cerrar el registro y crear las usuarias
1. **Authentication** → **Sign In / Providers**:
   - Dejá **Email** activado.
   - **Apagá "Allow new users to sign up"** y guardá. Es importante: así nadie de afuera puede crearse una cuenta; las usuarias las crea solo la administración.
2. **Authentication** → **Users** → **Add user** → **Create new user**, una vez por cada una:
   - El correo de María y una contraseña provisoria. Marcá **Auto Confirm User**.
   - Lo mismo con el correo de Nazarena.
   - Las contraseñas provisorias se las dan en persona; después cada una la cambia.

## 5. Darles nombre y roles
1. **SQL Editor** → **New query**. Pegá el contenido de `supabase/002_equipo.sql`.
2. **Solo en el editor de Supabase**, cambiá los dos correos de ejemplo por los reales. El archivo del repositorio queda con los ejemplos, porque GitHub es público.
3. Tocá **Run**. Abajo tiene que aparecer una tabla con 2 filas: María y Nazarena, cada una con `administracion, arreglos, atencion`.

## 5b. Aplicar la revisión del esquema
1. **SQL Editor** → **New query**. Pegá el contenido de `supabase/003_revision.sql` y tocá **Run**.
2. Agrega los permisos para que la pantalla pueda leer y escribir (sin ellos da "permission denied"), las reglas por rol, los índices y el control de fechas en la tabla. Corre todo junto: si algo falla, no se aplica nada y me avisás el mensaje.
3. Se ejecuta una sola vez, después de `001` y `002`.

## 6. Pasarme los dos datos para conectar "Hoy"
En **Project Settings** → **API Keys** (o **Data API**) están:
- **Project URL**, del estilo `https://abcdefgh.supabase.co`.
- **Publishable key**, que empieza con `sb_publishable_…`. En proyectos viejos se llama *anon public*.

Esos dos sí me los podés pasar: son públicos a propósito y van dentro de la página. Lo que protege los datos son las reglas de Row Level Security y el inicio de sesión.

**Nunca me mandes ni pegues en el código:**
- la **Secret key** (`sb_secret_…`) ni la *service_role*: saltean todas las reglas;
- la contraseña de la base de datos;
- las contraseñas de María y Nazarena.
