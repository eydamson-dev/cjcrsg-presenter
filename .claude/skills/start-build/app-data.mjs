// The test data of the hidden copy: made up services, and hymns that are free of copyright.

import { execFileSync } from "node:child_process"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { deflateSync } from "node:zlib"

const CREATED = Date.UTC(2026, 0, 4, 9)

const SONGS = {
    "Amazing Grace": {
        artist: "John Newton",
        parts: [
            ["verse", "Amazing grace, how sweet the sound|That saved a wretch like me|I once was lost, but now am found|Was blind, but now I see"],
            ["verse", "'Twas grace that taught my heart to fear|And grace my fears relieved|How precious did that grace appear|The hour I first believed"],
            ["verse", "Through many dangers, toils and snares|I have already come|'Tis grace hath brought me safe thus far|And grace will lead me home"],
            ["verse", "When we've been there ten thousand years|Bright shining as the sun|We've no less days to sing God's praise|Than when we'd first begun"]
        ]
    },
    "Blessed Assurance": {
        artist: "Fanny J. Crosby",
        parts: [
            ["verse", "Blessed assurance, Jesus is mine|O what a foretaste of glory divine|Heir of salvation, purchase of God|Born of His Spirit, washed in His blood"],
            ["chorus", "This is my story, this is my song|Praising my Savior all the day long|This is my story, this is my song|Praising my Savior all the day long"],
            ["verse", "Perfect submission, perfect delight|Visions of rapture now burst on my sight|Angels descending bring from above|Echoes of mercy, whispers of love"]
        ]
    },
    "Holy, Holy, Holy! Lord God Almighty": { artist: "Reginald Heber", parts: [["verse", "Holy, holy, holy! Lord God Almighty|Early in the morning our song shall rise to Thee"]] }
}

const TITLES =
    "Abide with Me|All Creatures of Our God and King|All Hail the Power of Jesus' Name|Be Thou My Vision|Christ the Lord Is Risen Today|Come, Thou Fount of Every Blessing|Crown Him with Many Crowns|Fairest Lord Jesus|For the Beauty of the Earth|Great Is the Lord|I Need Thee Every Hour|I Surrender All|It Is Well with My Soul|Jesus Paid It All|Jesus Shall Reign|Joy to the World|Just As I Am|My Hope Is Built on Nothing Less|Nearer, My God, to Thee|O for a Thousand Tongues to Sing|O Worship the King|Praise to the Lord, the Almighty|Rock of Ages|Softly and Tenderly|Stand Up, Stand Up for Jesus|Take My Life and Let It Be|To God Be the Glory|What a Friend We Have in Jesus|When I Survey the Wondrous Cross".split(
        "|"
    )

const lines = (text, size) => text.split("|").map((value) => ({ align: "", text: [{ value, style: `font-size: ${size}px;` }] }))

function item(name, category, slides, meta = {}) {
    const ids = slides.map((_, i) => `slide${i}`)
    return {
        name,
        private: false,
        category,
        settings: { activeLayout: "layout", template: category === "song" ? "default" : null },
        timestamps: { created: CREATED, modified: CREATED, used: null },
        quickAccess: {},
        meta: { title: name, ...meta },
        slides: Object.fromEntries(ids.map((id, i) => [id, slides[i]])),
        layouts: { layout: { name: "Default", notes: "", slides: ids.map((id) => ({ id })) } },
        media: {}
    }
}

const songSlide = ([group, text]) => ({
    group: group[0].toUpperCase() + group.slice(1),
    globalGroup: group,
    color: group === "chorus" ? "#f525d2" : "#5825f5",
    settings: {},
    notes: "",
    items: [{ type: "text", style: "top:88px;left:50px;height:904px;width:1820px;", align: "", lines: lines(text, 100) }]
})

const infoSlide = (text) => ({ group: "", color: null, settings: {}, notes: "", items: [{ style: "top:300px;left:110px;height:480px;width:1700px;", align: "", lines: lines(text, 120) }] })

/** A picture with two colors, as a PNG file. */
function picture([r, g, b], width = 640, height = 360) {
    const raw = Buffer.alloc((width * 3 + 1) * height)
    for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++)
            raw.set(
                [r, g, b].map((color) => Math.round(color * (1 - (0.7 * y) / height))),
                y * (width * 3 + 1) + 1 + x * 3
            )
    const chunk = (type, data) => {
        const body = Buffer.concat([Buffer.from(type), data])
        const size = Buffer.alloc(4)
        const crc = Buffer.alloc(4)
        size.writeUInt32BE(data.length)
        crc.writeUInt32BE(crc32(body))
        return Buffer.concat([size, body, crc])
    }
    const head = Buffer.alloc(13)
    head.writeUInt32BE(width, 0)
    head.writeUInt32BE(height, 4)
    head.set([8, 2, 0, 0, 0], 8)
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))])
}

function crc32(data) {
    let crc = ~0
    for (const byte of data) {
        crc ^= byte
        for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0)
    }
    return ~crc >>> 0
}

function sound(seconds = 2, rate = 8000) {
    const data = Buffer.alloc(seconds * rate * 2)
    for (let i = 0; i < seconds * rate; i++) data.writeInt16LE(Math.round(6000 * Math.sin((2 * Math.PI * 440 * i) / rate)), i * 2)
    const head = Buffer.alloc(44)
    head.write("RIFF", 0)
    head.writeUInt32LE(36 + data.length, 4)
    head.write("WAVEfmt ", 8)
    head.writeUInt32LE(16, 16)
    head.writeUInt16LE(1, 20)
    head.writeUInt16LE(1, 22)
    head.writeUInt32LE(rate, 24)
    head.writeUInt32LE(rate * 2, 28)
    head.writeUInt16LE(2, 32)
    head.writeUInt16LE(16, 34)
    head.write("data", 36)
    head.writeUInt32LE(data.length, 40)
    return Buffer.concat([head, data])
}

/** The files of a new installation, with or without content in it. */
export function seed(folder, empty = false) {
    const write = (path, content) => {
        mkdirSync(join(folder, path, ".."), { recursive: true })
        writeFileSync(join(folder, path), typeof content === "string" || Buffer.isBuffer(content) ? content : JSON.stringify(content))
    }

    const pictures = join(folder, "home/Pictures")
    const videos = join(folder, "home/Videos")
    const servers = ["remote", "stage", "controller", "output_stream", "companion", "cam"]
    write("profile/config.json", { loaded: true, maximized: false, bounds: { x: 0, y: 0, width: 1500, height: 900 }, dataPath: join(folder, "data") })
    write("profile/settings.json", {
        initialized: true,
        language: "en",
        alertUpdates: false,
        autosave: "never",
        openedFolders: ["default"],
        activeProject: empty ? null : "sunday",
        // the owner's own app uses the same ports
        disabledServers: Object.fromEntries(servers.map((id) => [id, true])),
        mediaFolders: {
            pictures: { name: "category.pictures", icon: "folder", path: pictures, default: true },
            videos: { name: "category.videos", icon: "folder", path: videos, default: true }
        }
    })
    if (empty) return

    const shows = {}
    for (const [name, { artist, parts }] of Object.entries(SONGS)) shows[name] = item(name, "song", parts.map(songSlide), { artist })
    for (const name of TITLES) shows[name] = item(name, "song", [songSlide(["verse", `${name}|The words of the first verse`])])
    shows["Announcements"] = item("Announcements", "presentation", ["Welcome!", "Prayer meeting|Wednesday, 7 PM", "Youth night|Friday, 6 PM", "See you next Sunday!"].map(infoSlide))
    shows["Sermon notes"] = item("Sermon notes", "presentation", ["Walking by faith|2 Corinthians 5:7", "Three things to remember"].map(infoSlide))

    const id = (name) => name.toLowerCase().replace(/[^a-z]+/g, "_")
    for (const [name, show] of Object.entries(shows)) write(`data/Shows/${name.replace(/[/:]/g, ",")}.show`, [id(name), show])
    write("profile/shows.json", Object.fromEntries(Object.entries(shows).map(([name, { category, timestamps, quickAccess }]) => [id(name), { name, category, timestamps, quickAccess }])))

    Object.entries({ "Blue sky": [90, 150, 230], "Green hills": [80, 170, 90], Sunset: [240, 140, 60], "A picture with a very long name from the camera of a phone": [150, 90, 180] }).forEach(([name, color]) => write(`home/Pictures/${name}.png`, picture(color)))
    mkdirSync(videos, { recursive: true })
    try {
        execFileSync("ffmpeg", ["-loglevel", "error", "-f", "lavfi", "-i", "testsrc2=size=640x360:rate=15:duration=4", "-pix_fmt", "yuv420p", join(videos, "Moving colors.mp4")])
    } catch {
        // no video without ffmpeg
    }
    write("data/Audio/Bell.wav", sound())

    const sunday = [{ id: id("Announcements") }, { id: id("Amazing Grace") }, { id: id("Blessed Assurance") }, { name: "Blue sky", id: join(pictures, "Blue sky.png"), type: "image" }]
    write("data/Config/projects.json", {
        projects: {
            sunday: { name: "Sunday service, Jan 4", created: CREATED, used: CREATED, parent: "default", shows: sunday },
            evening: { name: "Evening service", created: CREATED - 1, parent: "default", shows: [] }
        },
        folders: { default: { name: "Services", parent: "/" } },
        projectTemplates: {}
    })
}
