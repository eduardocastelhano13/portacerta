START TRANSACTION;

UPDATE usuarios
SET perfil = 'locatario'
WHERE LOWER(TRIM(COALESCE(perfil, ''))) = 'usuario';

UPDATE usuarios
SET perfil = 'admin'
WHERE LOWER(TRIM(COALESCE(perfil, ''))) = 'administrador';

UPDATE usuarios
SET perfil = 'proprietario'
WHERE LOWER(TRIM(COALESCE(perfil, ''))) = 'parceiro';

UPDATE usuarios
SET perfil = 'locatario'
WHERE perfil IS NULL
   OR TRIM(perfil) = ''
   OR LOWER(TRIM(perfil)) NOT IN ('locatario', 'proprietario', 'admin');

INSERT INTO locatarios (usuario_id)
SELECT u.id
FROM usuarios u
LEFT JOIN locatarios l
  ON l.usuario_id = u.id
WHERE u.perfil = 'locatario'
  AND l.id IS NULL;

ALTER TABLE usuarios
  MODIFY perfil ENUM('locatario', 'proprietario', 'admin') NOT NULL DEFAULT 'locatario';

COMMIT;
