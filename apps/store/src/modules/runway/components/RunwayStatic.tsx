import { PayloadImage } from "@/components/PayloadImage";

import type { RunwayDTO } from "../contracts";

import styles from "../runway.module.css";

const Image = ({ image }: { image: RunwayDTO["looks"][number]["model"] }) => (
  <PayloadImage
    src={image.src}
    alt={image.alt}
    width={image.width}
    height={image.height}
    sizes="(max-width: 820px) 92vw, 45vw"
    className={styles.staticImage}
  />
);

/**
 * Server-rendered and no-JS fallback. All editorial links remain usable. The
 * full-page variant renders the page `h1` here so it exists before hydration.
 */
export const RunwayStatic = ({
  data,
  showIntro = false,
}: {
  data: RunwayDTO;
  showIntro?: boolean;
}) => (
  <div className={styles.staticWrap}>
    {showIntro ? (
      <header className={styles.staticIntro}>
        <h1 className={styles.title}>{data.title}</h1>
        {data.description ? (
          <p className={styles.description}>{data.description}</p>
        ) : null}
      </header>
    ) : null}
    <div className={styles.staticList}>
      {data.looks.map((look) => (
        <article className={styles.staticLook} key={look.key}>
          <Image image={look.model} />
          <div>
            <h2 className={styles.lookTitle}>{look.title}</h2>
            {look.caption ? (
              <p className={styles.lookText}>{look.caption}</p>
            ) : null}
            {look.products.length > 0 ? (
              <div className={styles.staticProducts}>
                {look.products.map((product) => (
                  <a
                    className={styles.staticProduct}
                    href={product.href}
                    key={product.id}
                  >
                    <span>{product.title}</span>
                    {product.priceLabel ? (
                      <span>{product.priceLabel}</span>
                    ) : null}
                  </a>
                ))}
              </div>
            ) : null}
          </div>
        </article>
      ))}
    </div>
  </div>
);

export default RunwayStatic;
