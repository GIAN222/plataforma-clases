
-- ============================================================
-- PLATAFORMA DE GESTIÓN DE CLASES - ESQUEMA POSTGRESQL (NEON)
-- ============================================================

-- 1. Catálogo de idiomas (escalable para agregar más en el futuro)
CREATE TABLE IF NOT EXISTS idiomas (
    id SERIAL PRIMARY KEY,
    nombre VARCHAR(80) NOT NULL UNIQUE
);

-- 2. Tabla base de usuarios (refleja la clase padre Persona)
CREATE TABLE IF NOT EXISTS personas (
    id SERIAL PRIMARY KEY,
    nombre_completo VARCHAR(150) NOT NULL,
    correo VARCHAR(150) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    rol VARCHAR(20) NOT NULL CHECK (rol IN ('ESTUDIANTE', 'PROFESOR', 'ADMIN')),
    idioma_id INTEGER REFERENCES idiomas(id) ON DELETE SET NULL,
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Disponibilidad mensual publicada por cada profesor
CREATE TABLE IF NOT EXISTS horarios_disponibles (
    id SERIAL PRIMARY KEY,
    profesor_id INTEGER NOT NULL REFERENCES personas(id) ON DELETE CASCADE,
    idioma_id INTEGER NOT NULL REFERENCES idiomas(id) ON DELETE RESTRICT,
    fecha_inicio TIMESTAMPTZ NOT NULL,
    fecha_fin TIMESTAMPTZ NOT NULL,
    estado VARCHAR(20) NOT NULL DEFAULT 'DISPONIBLE'
        CHECK (estado IN ('DISPONIBLE', 'RESERVADO', 'CANCELADO')),
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_rango_horario CHECK (fecha_fin > fecha_inicio),
    CONSTRAINT uq_profesor_horario UNIQUE (profesor_id, fecha_inicio)
);

-- 4. Clases apartadas por los estudiantes
CREATE TABLE IF NOT EXISTS reservas (
    id SERIAL PRIMARY KEY,
    horario_id INTEGER NOT NULL UNIQUE REFERENCES horarios_disponibles(id) ON DELETE RESTRICT,
    estudiante_id INTEGER NOT NULL REFERENCES personas(id) ON DELETE CASCADE,
    profesor_id INTEGER NOT NULL REFERENCES personas(id) ON DELETE CASCADE,
    idioma_id INTEGER NOT NULL REFERENCES idiomas(id) ON DELETE RESTRICT,
    estado VARCHAR(20) NOT NULL DEFAULT 'CONFIRMADA'
        CHECK (estado IN ('CONFIRMADA', 'CANCELADA', 'COMPLETADA')),
    reservado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Tokens de un solo uso para recuperación segura de contraseña
CREATE TABLE IF NOT EXISTS tokens_recuperacion (
    id SERIAL PRIMARY KEY,
    persona_id INTEGER NOT NULL REFERENCES personas(id) ON DELETE CASCADE,
    token_hash VARCHAR(255) NOT NULL UNIQUE,
    expira_en TIMESTAMPTZ NOT NULL,
    usado BOOLEAN NOT NULL DEFAULT FALSE,
    creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Índices para consultas rápidas en producción
CREATE INDEX IF NOT EXISTS idx_personas_rol_idioma
    ON personas (rol, idioma_id);

CREATE INDEX IF NOT EXISTS idx_horarios_disponibilidad
    ON horarios_disponibles (profesor_id, estado, fecha_inicio);

CREATE INDEX IF NOT EXISTS idx_horarios_idioma_fecha
    ON horarios_disponibles (idioma_id, estado, fecha_inicio);

CREATE INDEX IF NOT EXISTS idx_reservas_profesor
    ON reservas (profesor_id, reservado_en);

CREATE INDEX IF NOT EXISTS idx_reservas_estudiante
    ON reservas (estudiante_id, reservado_en);

-- 7. Datos iniciales de idiomas
INSERT INTO idiomas (nombre) VALUES
    ('Inglés'),
    ('Francés'),
    ('Alemán'),
    ('Italiano'),
    ('Portugués'),
    ('Español')
ON CONFLICT (nombre) DO NOTHING;
