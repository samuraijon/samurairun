import registry from "./image-registry.json";

export type ImageRecord = {
  id: string;
  label?: string;
  alt: string;
  caption: string;
  credit: string;
  license: string;
  licenseUrl: string;
  sourceUrl: string;
  changes: string;
  width: number;
  height: number;
  fallback: string;
  webp: string;
  jpeg: string;
  sizes: string;
};

const data = registry as unknown as {
  hero: ImageRecord;
  plates: ImageRecord[];
  season: ImageRecord[];
};

export const images = data;

const base = import.meta.env.BASE_URL;
export const asset = (path: string) => `${base}${path}`;

const srcSet = (value: string) =>
  value
    .split(",")
    .map((entry) => {
      const [path, width] = entry.trim().split(/\s+/);
      return `${asset(path)} ${width}`;
    })
    .join(", ");

function Credit({ image }: { image: ImageRecord }) {
  return (
    <small className="census-plate__credit">
      Photograph: {image.credit} ·{" "}
      <a href={image.licenseUrl} rel="license">
        {image.license}
      </a>{" "}
      · <a href={image.sourceUrl}>source</a> · <a href="#/credits">image credits</a>
    </small>
  );
}

export function Picture({
  image,
  sizes,
  eager = false,
}: {
  image: ImageRecord;
  sizes?: string;
  eager?: boolean;
}) {
  return (
    <picture>
      <source type="image/webp" srcSet={srcSet(image.webp)} sizes={sizes ?? image.sizes} />
      <img
        src={asset(image.fallback)}
        srcSet={srcSet(image.jpeg)}
        sizes={sizes ?? image.sizes}
        alt={image.alt}
        width={image.width}
        height={image.height}
        loading={eager ? "eager" : "lazy"}
        decoding="async"
      />
    </picture>
  );
}

export function Plate({
  image,
  variant = "inset",
}: {
  image: ImageRecord;
  variant?: "hero" | "inset" | "wide";
}) {
  if (variant === "hero") {
    return (
      <picture className="census-hero__media">
        <source type="image/webp" srcSet={srcSet(image.webp)} sizes={image.sizes} />
        <img
          src={asset(image.fallback)}
          srcSet={srcSet(image.jpeg)}
          sizes={image.sizes}
          alt={image.alt}
          width={image.width}
          height={image.height}
          loading="eager"
          fetchPriority="high"
          decoding="async"
        />
      </picture>
    );
  }
  return (
    <figure className={`census-plate census-plate--${variant}`}>
      <picture>
        <source type="image/webp" srcSet={srcSet(image.webp)} sizes={image.sizes} />
        <img
          src={asset(image.fallback)}
          srcSet={srcSet(image.jpeg)}
          sizes={image.sizes}
          alt={image.alt}
          width={image.width}
          height={image.height}
          loading="lazy"
          decoding="async"
        />
      </picture>
      <figcaption>
        <span>{image.caption}</span>
        <em>Illustrative; not a census record.</em>
        <Credit image={image} />
      </figcaption>
    </figure>
  );
}

export function SeasonStrip() {
  return (
    <div className="census-seasons">
      {images.season.map((image) => (
        <figure key={image.id} className="census-season">
          <picture>
            <source type="image/webp" srcSet={srcSet(image.webp)} sizes={image.sizes} />
            <img
              src={asset(image.fallback)}
              srcSet={srcSet(image.jpeg)}
              sizes={image.sizes}
              alt={image.alt}
              width={image.width}
              height={image.height}
              loading="lazy"
              decoding="async"
            />
          </picture>
          <figcaption>
            <strong>{image.label}</strong>
            <span>{image.caption}</span>
            <small>
              {image.credit} ·{" "}
              <a href={image.licenseUrl} rel="license">
                {image.license}
              </a>
            </small>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}

/**
 * The images the paper actually shows.  Only the hero is in use today: the
 * plate and season entries stay in the registry for later use, but a credit
 * line must not describe a photograph a reader cannot see.
 */
export const shownImages: ImageRecord[] = [images.hero];

export function CreditsPage() {
  const all = shownImages;
  return (
    <main className="census-credits">
      <h1>Image credits</h1>
      <p className="census-lede">
        Every photograph on this site is freely licensed and locally hosted. Each entry records the
        photographer, the licence, the original file and the changes made here. None of the
        photographs is a census record: they are illustrations of the places and conditions the
        data describe.
      </p>
      <div className="census-credits__grid">
        {all.map((image) => (
          <article key={image.id} className="census-credit">
            <img
              src={asset(image.fallback)}
              alt={image.alt}
              width={image.width}
              height={image.height}
              loading="lazy"
              decoding="async"
            />
            <h2>{image.caption}</h2>
            <dl>
              <dt>Photographer</dt>
              <dd>{image.credit}</dd>
              <dt>Licence</dt>
              <dd>
                <a href={image.licenseUrl} rel="license">
                  {image.license}
                </a>
              </dd>
              <dt>Source</dt>
              <dd>
                <a href={image.sourceUrl}>Wikimedia Commons</a>
              </dd>
              <dt>Changes</dt>
              <dd>{image.changes}</dd>
            </dl>
          </article>
        ))}
      </div>
      <p className="census-credits__note">
        CC BY and CC BY-SA images remain under their original licences. Where an image has been
        cropped, resized or colour-graded, that adaptation is released under the same licence as
        the original. CC0 images are credited as a matter of practice. The site does not imply
        that any photographer or event endorses this research.
      </p>
    </main>
  );
}
