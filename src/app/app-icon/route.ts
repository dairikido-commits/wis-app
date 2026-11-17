import { ImageResponse } from "next/og";
import { createElement } from "react";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export async function GET(request: Request) {
  const requestedSize = Number(
    new URL(request.url).searchParams.get("size")
  );

  const size = [180, 192, 512].includes(requestedSize)
    ? requestedSize
    : 512;

  const image = await readFile(
    join(process.cwd(), "public", "wis-logo.jpg")
  );

  const imageUrl = `data:image/jpeg;base64,${image.toString("base64")}`;

  return new ImageResponse(
    createElement(
      "div",
      {
        style: {
          position: "relative",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          width: "100%",
          height: "100%",
          backgroundColor: "#ffffff",
        },
      },
      createElement("img", {
        src: imageUrl,
        alt: "W+I&S",
        width: size,
        height: size,
        style: {
          objectFit: "contain",
        },
      }),
      createElement("div", {
        style: {
          position: "absolute",
          bottom: 0,
          left: 0,
          width: "100%",
          height: Math.ceil(size * 0.015),
          backgroundColor: "#ffffff",
        },
      })
    ),
    {
      width: size,
      height: size,
      headers: {
        "Cache-Control": "public, max-age=3600",
      },
    }
  );
}