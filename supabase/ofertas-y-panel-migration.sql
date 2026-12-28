-- Ofertas, codigos de descuento, archivar productos, ordenar fotos, registrar
-- encargos y recordatorios de pago. Correr despues de comprobantes-migration.sql.
--
-- Solo agrega: no cambia ni borra nada de lo que ya hay, asi que la version
-- publicada de la tienda sigue andando igual despues de correrlo.
--
-- Reemplaza bautistabrey2006@gmail.com por el mail real del dueño, igual que en
-- admin-policies.sql.

BEGIN;

-- Archivado: no se ve en la tienda, pero sigue en el panel.
-- Oferta: porcentaje sobre el precio de todos los talles, con vencimiento
-- opcional (NULL = hasta que se saque a mano).
ALTER TABLE public.producto
    ADD COLUMN archivado boolean NOT NULL DEFAULT false,
    ADD COLUMN oferta_porcentaje smallint
        CHECK (oferta_porcentaje BETWEEN 1 AND 90),
    ADD COLUMN oferta_hasta timestamptz;

-- Para cambiar el orden de las fotos sin borrarlas y volverlas a cargar.
CREATE POLICY "admin update producto_imagen"
ON public.producto_imagen
FOR UPDATE
TO authenticated
USING (lower(auth.jwt()->>'email') = 'bautistabrey2006@gmail.com')
WITH CHECK (lower(auth.jwt()->>'email') = 'bautistabrey2006@gmail.com');

-- Codigos de descuento. El publico no los puede leer (se podrian listar): los
-- valida el servidor con la secret key.
CREATE TABLE public.cupon (
    codigo text PRIMARY KEY CHECK (codigo ~ '^[A-Z0-9]{3,20}$'),
    porcentaje smallint NOT NULL CHECK (porcentaje BETWEEN 1 AND 90),
    hasta timestamptz,
    usos_maximos integer CHECK (usos_maximos > 0),
    activo boolean NOT NULL DEFAULT true,
    creado timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.cupon ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admin all cupon"
ON public.cupon
FOR ALL
TO authenticated
USING (lower(auth.jwt()->>'email') = 'bautistabrey2006@gmail.com')
WITH CHECK (lower(auth.jwt()->>'email') = 'bautistabrey2006@gmail.com');

-- El codigo queda en el pedido aunque despues se borre el cupon.
-- recordatorio: cuando se le mando el mail de "te falta transferir".
ALTER TABLE public.pedido
    ADD COLUMN cupon text,
    ADD COLUMN recordatorio timestamptz;

-- Los encargos se arreglan por WhatsApp: aca queda anotado que se pidio, con el
-- mismo numero que va en el mensaje. Sin datos del cliente.
CREATE TABLE public.encargo (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    creado timestamptz NOT NULL DEFAULT now(),
    id_producto integer REFERENCES public.producto (id_producto)
        ON DELETE SET NULL,
    nombre text NOT NULL,
    talle text,
    cantidad integer NOT NULL CHECK (cantidad BETWEEN 1 AND 20),
    precio_usd numeric NOT NULL,
    estado text NOT NULL DEFAULT 'nuevo'
        CHECK (estado IN ('nuevo', 'pedido', 'entregado', 'descartado')),
    nota text
);

ALTER TABLE public.encargo ENABLE ROW LEVEL SECURITY;

CREATE INDEX encargo_creado_idx ON public.encargo (creado DESC);

-- Los crea el servidor; el admin los ve, los mueve de estado y los borra.
CREATE POLICY "admin read encargo"
ON public.encargo
FOR SELECT
TO authenticated
USING (lower(auth.jwt()->>'email') = 'bautistabrey2006@gmail.com');

CREATE POLICY "admin update encargo"
ON public.encargo
FOR UPDATE
TO authenticated
USING (lower(auth.jwt()->>'email') = 'bautistabrey2006@gmail.com')
WITH CHECK (lower(auth.jwt()->>'email') = 'bautistabrey2006@gmail.com');

CREATE POLICY "admin delete encargo"
ON public.encargo
FOR DELETE
TO authenticated
USING (lower(auth.jwt()->>'email') = 'bautistabrey2006@gmail.com');

COMMIT;
