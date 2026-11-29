"use client";

import { useRef, useState, useTransition } from "react";

const SIZE = 480; // pixels; plenty for a profile picture and only ~50 KB

/**
 * Picks a photo (on phones: camera or library), crops it to a centred square, shrinks it and sends
 * it to `action` as the form field "photo".
 */
export function PhotoUpload({
  action,
  label,
  className,
}: {
  action: (form: FormData) => Promise<void>;
  label: string;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  async function upload(file: File) {
    setError("");
    let photo: Blob;
    try {
      photo = await squareJpeg(file);
    } catch {
      setError("That file couldn't be opened as a picture. Try a JPG or PNG photo.");
      return;
    }
    const form = new FormData();
    form.append("photo", photo, "photo.jpg");
    startTransition(() => action(form));
  }

  return (
    <>
      <button type="button" disabled={pending} onClick={() => input.current?.click()} className={className}>
        {pending ? "Uploading…" : label}
      </button>
      <input
        ref={input}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) upload(file);
        }}
      />
      {error && <p className="mt-1 text-xs text-rose-700">{error}</p>}
    </>
  );
}

async function squareJpeg(file: File): Promise<Blob> {
  const image = await createImageBitmap(file, { imageOrientation: "from-image" });
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  canvas.getContext("2d")!.drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  image.close();
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Could not encode photo"))), "image/jpeg", 0.85),
  );
}
