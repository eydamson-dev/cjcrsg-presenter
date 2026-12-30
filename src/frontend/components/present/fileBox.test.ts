import { describe, expect, it, vi } from "vitest"

vi.mock("../../show/slides", () => ({ replaceVirtualBreaks: (text: string) => text }))
vi.mock("../../utils/language", () => ({ translateText: (text: string) => text }))
vi.mock("../helpers/historyHelpers", () => ({ setDrawerTabData: () => null }))

import { changeCommon, readCommon } from "./commonTools"
import { FULL_BOX, getBoxCSS, getCroppedSize, joinFileBox, splitFileBox } from "./fileBox"

describe("the settings of a file in the Common tools", () => {
    it("are the same after they were put together and taken apart", () => {
        const files = [{}, { box: "border-width:14px;border-style:solid;border-color:#FFFFFF;" }, { box: "transform:rotate(90deg);", flipped: true, flippedY: true, filter: "opacity(0.4) contrast(1.2) sepia(1)" }, { box: "left:480px;top:270px;width:960px;height:540px;" }]
        files.forEach((file: any) => {
            const { box, flipped, flippedY, filter } = file
            expect(splitFileBox(joinFileBox(file), filter)).toEqual({ box, flipped, flippedY, filter })
        })
    })

    it("has the look of an older file, that gets no box from it", () => {
        const older = { flipped: true, filter: "brightness(1.2) opacity(50%)" }
        expect(readCommon(joinFileBox(older))).toMatchObject({ flipX: true, flipY: false, opacity: 50, width: 1920, height: 1080 })
        expect(splitFileBox(joinFileBox(older), older.filter)).toEqual({ ...older, box: undefined, flippedY: undefined })
    })

    it("keeps Opacity and Flip out of the box", () => {
        const changed = changeCommon(changeCommon(joinFileBox({}), { key: "opacity", value: 30 }), { key: "flip", axis: "Y" })
        expect(splitFileBox(changed, "sepia(1)")).toEqual({ box: undefined, flipped: undefined, flippedY: true, filter: "opacity(0.3) sepia(1)" })
        expect(splitFileBox(FULL_BOX, "opacity(0.3) sepia(1)").filter).toBe("sepia(1)")
    })

    it("changes the size around the middle of the screen, and Reset takes it off", () => {
        const half = changeCommon(joinFileBox({}), { key: "size", value: 50 }, FULL_BOX)
        expect(readCommon(half, FULL_BOX)).toMatchObject({ left: 480, top: 270, width: 960, height: 540, size: 50 })
        expect(splitFileBox(changeCommon(half, { key: "reset" }, FULL_BOX)).box).toBeUndefined()
    })
})

describe("the box on the screen", () => {
    const BORDER = "border-width:10.8px;border-style:solid;"
    const wide = { width: 4000, height: 1000 }

    it("has no style without a box", () => {
        expect(getBoxCSS(undefined, "contain", wide)).toBeNull()
        expect(getBoxCSS("", "cover", null)).toBeNull()
    })

    it("has the border around the picture as it is seen", () => {
        const contained = getBoxCSS(BORDER, "contain", wide)!
        expect(contained.frame).toContain("border-width:1cqh;")
        expect(contained.frame).toContain("width:calc(min(100cqw - 2cqh, (100cqh - 2cqh) * 4) + 2cqh);")
        expect(getBoxCSS(BORDER, "cover", wide)!.frame).toContain("width:100%;height:100%;")
        // can't be read
        expect(getBoxCSS(BORDER, "contain", null)!.frame).toContain("width:100%;height:100%;")
    })

    it("turns the box, and fills it with the color behind", () => {
        const { box, frame } = getBoxCSS("transform:perspective(1080px) rotate(90deg);background-color:#000000;border-radius:108px;", "contain", wide)!
        expect(box).toContain("transform:perspective(100cqh) rotate(90deg);background-color:#000000;border-radius:10cqh;")
        expect(frame).toContain("border-radius:10cqh;")
        expect(frame).not.toMatch(/transform|background/)
    })

    it("follows what is cut off", () => {
        expect(getCroppedSize(wide, { left: 1000, bottom: 500 })).toEqual({ width: 3000, height: 500 })
        expect(getCroppedSize(wide, { left: 5000 })).toBeNull()
    })
})
