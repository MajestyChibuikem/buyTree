import { useRef, useState } from 'react';

// Product photos. Below `lg` the main photo is a strip you swipe through; from `lg`
// up it is one photo filling a sticky half-page column. Thumbnails drive both.
export default function ProductGallery({ images, name }) {
  const [selected, setSelected] = useState(0);
  const stripRef = useRef(null);

  const onSwipe = () => {
    const strip = stripRef.current;
    if (!strip?.clientWidth) return;
    setSelected(Math.min(images.length - 1, Math.max(0, Math.round(strip.scrollLeft / strip.clientWidth))));
  };

  const show = (index) => {
    setSelected(index);
    const strip = stripRef.current;
    strip?.scrollTo({ left: index * strip.clientWidth });
  };

  return (
    <div className="w-full lg:w-1/2 lg:sticky lg:top-[80px] lg:h-[calc(100vh-80px)] bg-zinc-50 flex flex-col lg:border-r border-zinc-100">
      {/* The strip's photos are absolutely positioned, so it needs a height of its own on phones. */}
      <div className="relative w-full h-[min(125vw,50svh)] lg:h-auto lg:flex-1 overflow-hidden bg-zinc-100">
        {images.length > 0 ? (
          <>
            <div
              ref={stripRef}
              onScroll={onSwipe}
              className="lg:hidden absolute inset-0 flex overflow-x-auto overscroll-x-contain snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            >
              {images.map((image, index) => (
                <img
                  key={index}
                  src={image}
                  alt={images.length > 1 ? `${name}, photo ${index + 1} of ${images.length}` : name}
                  loading={index === 0 ? 'eager' : 'lazy'}
                  className="w-full h-full shrink-0 snap-center snap-always object-cover"
                />
              ))}
            </div>
            <img
              src={images[selected]}
              alt={name}
              className="hidden lg:block absolute inset-0 w-full h-full object-cover"
            />
            {images.length > 1 && (
              <div className="lg:hidden absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-black/60 text-white text-[11px] font-bold tabular-nums">
                {selected + 1} / {images.length}
              </div>
            )}
          </>
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-zinc-300 font-black text-4xl tracking-tighter">NO IMAGE</span>
          </div>
        )}
      </div>

      {images.length > 1 && (
        <div className="h-24 lg:h-32 flex px-5 py-3 gap-3 lg:p-4 lg:gap-4 overflow-x-auto bg-white lg:border-t border-zinc-100 shrink-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {images.map((image, index) => (
            <button
              key={index}
              onClick={() => show(index)}
              aria-label={`Show photo ${index + 1}`}
              aria-current={selected === index}
              className={`h-full aspect-[4/5] shrink-0 overflow-hidden transition-all duration-300 ${
                selected === index ? 'ring-2 ring-zinc-900 ring-offset-2 opacity-100' : 'opacity-50 hover:opacity-100'
              }`}
            >
              <img src={image} alt="" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
