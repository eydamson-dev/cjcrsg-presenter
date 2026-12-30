import { describe, expect, it } from "vitest"
import type { MediaStyle } from "../../../types/Main"
import { changeStyle, getBackdropCSS, getElementCSS, getFrameCSS, getPictureCSS, getStyledSpeed, isSameStyle, layBackgroundStyle, LOOKS } from "./backgroundStyle"

const FILE: MediaStyle = { filter: "contrast(1.2)", flipped: true, flippedY: false, fit: "cover", fitOptions: { blurAmount: 6, blurOpacity: 0.3, fitPosition: "0% 0%" }, speed: "2" }
const css = (style: any, file: MediaStyle = {}, size?: any) => getPictureCSS(layBackgroundStyle(file, style), size)

describe("changing a style", () => {
    it("does not store the normal values", () => {
        expect(changeStyle(undefined, { x: 50, y: 50, flipX: false, flipY: false, dim: 0, opacity: 100, blur: 0, zoom: 100, contrast: 100, saturation: 100, look: "normal", speed: 1, size: undefined })).toBe(undefined)
        expect(changeStyle({ dim: 20, zoom: 150 }, { dim: 0 })).toEqual({ zoom: 150 })
        expect(changeStyle({ dim: 20, size: "cover" }, { size: undefined })).toEqual({ dim: 20 })
    })
    it("keeps 0 where it is not the normal value", () => {
        expect(changeStyle(undefined, { saturation: 0, x: 0 })).toEqual({ saturation: 0, x: 0 })
    })
    it("leaves out what it does not know, and stays within the limits", () => {
        expect(changeStyle("border-radius: 5px;" as any)).toBe(undefined)
        expect(changeStyle({ dim: 500, look: "unknown", size: "tiny", blur: "red;" } as any)).toEqual({ dim: 90 })
    })
    it("compares in any order", () => {
        expect(isSameStyle({ dim: 1, zoom: 200 }, { zoom: 200, dim: 1, blur: 0 })).toBe(true)
        expect(isSameStyle(undefined, {})).toBe(true)
        expect(isSameStyle({ dim: 1 }, undefined)).toBe(false)
    })
})

describe("laying it over the style of the file", () => {
    it("changes nothing without a style", () => {
        expect(layBackgroundStyle(FILE, undefined)).toBe(FILE)
        expect(layBackgroundStyle(FILE, { dim: 0 })).toBe(FILE)
    })
    it("adds to what the file has, in a fixed order", () => {
        const laid = layBackgroundStyle(FILE, { look: "sepia", saturation: 50, contrast: 90, blur: 10.8, dim: 40, flipX: true, flipY: true, size: "contain", speed: 1.5 })
        expect(laid.filter).toBe("contrast(1.2) brightness(0.6) blur(1cqh) contrast(0.9) saturate(0.5) sepia(1)")
        expect([laid.flipped, laid.flippedY, laid.fit, laid.speed]).toEqual([false, true, "contain", "3"])
        expect(FILE.filter).toBe("contrast(1.2)")
    })
    it("has the speed of the file when it has none", () => {
        expect(layBackgroundStyle(FILE, { dim: 1 }).speed).toBe("2")
        expect([getStyledSpeed("2", { dim: 1 }), getStyledSpeed(undefined, { speed: 0.5 })]).toEqual([undefined, 0.5])
    })
    it("has 11 looks", () => {
        expect(LOOKS).toHaveLength(11)
        expect(layBackgroundStyle({}, { look: "black_and_white" }).filter).toBe("grayscale(1)")
    })
})

describe("the CSS", () => {
    it("is as it was without a style", () => {
        expect(getPictureCSS(FILE)).toBe("width: 100%;height: 100%;object-fit: cover;object-position: 0% 0%;filter: contrast(1.2);image-rendering: initial;mix-blend-mode: normal;transform: scale(-1, 1);")
        expect(getPictureCSS({ fit: "blur" })).toContain("object-fit: contain;object-position: center;filter: ;")
        expect(getBackdropCSS({ fitOptions: { blurAmount: 9, blurOpacity: 0.5 } })).toContain("filter:  blur(9px) opacity(0.5);")
        expect(getBackdropCSS({ fitOptions: { blurAmount: 9 } }, { blurAmount: 4 })).toContain("blur(4px) opacity(0.3);")
        expect([getFrameCSS(FILE), getElementCSS(undefined), getElementCSS({ size: "cover", x: 0 })]).toEqual(["", "", ""])
    })
    it("fills with a blurred copy that is as bright as the picture, when a song chose it", () => {
        expect(getBackdropCSS(layBackgroundStyle(FILE, { size: "blur" }))).toContain("opacity(1);")
        expect(getBackdropCSS(layBackgroundStyle({ ...FILE, fit: "blur" }, { dim: 20 }))).toContain("opacity(0.3);")
    })
    it("puts the picture on the chosen side, also when it is flipped", () => {
        expect(css({ size: "cover", x: 0 })).toContain("object-fit: cover;object-position: 0% 50%;")
        expect(css({ size: "cover", x: 0, flipX: true })).toContain("object-position: 100% 50%;")
    })
    it("keeps the place of the output with its size, and not with another one", () => {
        expect(css({ dim: 10 }, FILE)).toContain("object-position: 0% 0%;")
        expect(css({ size: "cover" }, FILE)).toContain("object-position: 50% 50%;")
    })
    it("zooms from the chosen side", () => {
        expect(css({ zoom: 200 })).toContain("transform: translate(0cqw, 0cqh) scale(2, 2);")
        expect(css({ zoom: 200, x: 0, y: 100 })).toContain("transform: translate(50cqw, -50cqh) scale(2, 2);")
    })
    it("is a little larger with blur", () => {
        expect(css({ blur: 27 })).toContain("transform: scale(1.1, 1.1);")
    })
    it("has the size of the file for a slide of 1080 high", () => {
        const size = { width: 540, height: 1080 }
        expect(css({ size: "original" }, {}, size)).toContain("width: 50cqh;height: 100cqh;")
        expect(css({ size: "original" })).toContain("visibility: hidden;")
        expect(css({ size: "original" }, {}, null)).toContain("object-fit: contain;object-position: 50% 50%;")
    })
    it("has the opacity on the element around it", () => {
        expect(getFrameCSS(layBackgroundStyle({}, { opacity: 40 }))).toBe("container-type: size;overflow: hidden;opacity: 0.4;")
    })
    it("is for a player without size and place", () => {
        expect(getElementCSS({ size: "contain", x: 0, zoom: 150, dim: 50, flipX: true })).toBe("position: absolute;inset: 0;filter: brightness(0.5);transform: scale(-1.5, 1.5);")
    })
})
