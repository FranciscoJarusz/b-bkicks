import { cloudinaryUrl } from "@/utils/cloudinary.js";
import { WHATSAPP_NUMERO, urlWhatsApp } from "@/config.js";
import { diaDe } from "@/utils/ofertas.js";
import { precioDeLista } from "@/utils/precios.js";

const SITE_NAME = "B&B KICKS";

export function buildProductSchema(producto, { pageUrl, esEncargo = false }) {
    const disponibilidad = esEncargo
        ? "https://schema.org/PreOrder"
        : producto.stock > 0
          ? "https://schema.org/InStock"
          : "https://schema.org/OutOfStock";

    const imagenes = producto.images?.length
        ? producto.images
        : producto.image
          ? [producto.image]
          : [];

    // Google necesita el precio que paga cualquier comprador: el de lista.
    // Cuando los talles no valen todos lo mismo declaramos el rango, para no
    // prometerle a Google un precio unico que el comprador no siempre paga.
    const desde = precioDeLista(producto.priceMin ?? producto.price);
    const hasta = precioDeLista(producto.priceMax ?? producto.price);
    const comun = {
        priceCurrency: "USD",
        availability: disponibilidad,
        itemCondition: "https://schema.org/NewCondition",
        seller: { "@type": "Organization", name: SITE_NAME },
        // Con fecha de fin, Google deja de mostrar el precio rebajado a tiempo.
        ...(producto.ofertaHasta && {
            priceValidUntil: diaDe(producto.ofertaHasta),
        }),
    };

    const schema = {
        "@context": "https://schema.org",
        "@type": "Product",
        name: producto.name,
        url: pageUrl,
        offers:
            hasta > desde
                ? {
                      "@type": "AggregateOffer",
                      url: pageUrl,
                      lowPrice: String(desde),
                      highPrice: String(hasta),
                      offerCount: producto.specs?.talle?.length ?? 1,
                      ...comun,
                  }
                : {
                      "@type": "Offer",
                      url: pageUrl,
                      price: String(desde),
                      ...comun,
                  },
    };

    if (imagenes.length > 0) {
        schema.image = imagenes.map((img) =>
            cloudinaryUrl(img, { width: 1000, height: 1000 })
        );
    }
    if (producto.description) schema.description = producto.description;
    if (producto.marca) {
        schema.brand = { "@type": "Brand", name: producto.marca };
    }
    if (producto.category) schema.category = producto.category;

    return schema;
}

export function buildBreadcrumbSchema(items) {
    return {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: items.map(({ name, url }, i) => ({
            "@type": "ListItem",
            position: i + 1,
            name,
            item: url,
        })),
    };
}

export function buildOrganizationSchema(siteUrl) {
    const origin = new URL(siteUrl).origin;

    return {
        "@context": "https://schema.org",
        "@type": "Store",
        name: SITE_NAME,
        url: origin,
        logo: `${origin}/Logotipo.svg`,
        image: `${origin}/hero.webp`,
        description:
            "Tienda de sneakers y streetwear original en Buenos Aires. Envíos a toda Argentina.",
        telephone: `+${WHATSAPP_NUMERO}`,
        foundingDate: "2024",
        areaServed: { "@type": "Country", name: "Argentina" },
        address: {
            "@type": "PostalAddress",
            addressLocality: "Buenos Aires",
            addressCountry: "AR",
        },
        sameAs: ["https://www.instagram.com/bybkicks_/", urlWhatsApp()],
    };
}
