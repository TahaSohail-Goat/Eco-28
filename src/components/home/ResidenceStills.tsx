import { useLayoutEffect, useRef } from "react";
import type { Photo } from "../../content/media";
import { enterOnScreen } from "../../hooks/enterOnScreen";
import { residenceChapters } from "../../content/heroWalkthrough";
import { PhotoImage } from "../PhotoImage";

// Captured from the desktop walkthrough; names follow its chapter titles.
const views = [
  ["ground", "Ground floor"],
  ["first", "First floor"],
  ["second", "Second floor"],
  ["third", "Third floor"],
  ["terrace", "The sky terrace"],
] as const;

const stills = views.map(([name, title], index) => {
  const subtitle = residenceChapters.find((chapter) => chapter.title === title)!.subtitle;
  const item: Photo = {
    id: 9100 + index,
    slug: `residence-still-${name}`,
    category: "Model Studies",
    title,
    description: `Concept residence, ${title.toLowerCase()}`,
    width: 1200,
    height: 900,
    aspect_ratio: 4 / 3,
    src: `/media/residence-stills/${name}.webp`,
  };
  return { item, subtitle };
});

/** The walkthrough as still pictures, for phones and tablets that cannot run the 3D tour. */
export function ResidenceStills() {
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => enterOnScreen(ref.current!.querySelectorAll("figure"), "rise"), []);
  return (
    <section ref={ref} className="residence-stills section-pad" aria-labelledby="residence-stills-title">
      <p className="eyebrow">Concept residence</p>
      <h2 id="residence-stills-title">One home. Four levels.</h2>
      <div className="residence-stills-list">
        {stills.map(({ item, subtitle }, index) => (
          <figure key={item.slug}>
            <PhotoImage
              item={item}
              // The last picture spans both tablet columns.
              sizes={`(min-width: 768px) ${index === stills.length - 1 ? 92 : 46}vw, 90vw`}
            />
            <figcaption>
              <h3>{item.title}</h3>
              <p>{subtitle}</p>
            </figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
