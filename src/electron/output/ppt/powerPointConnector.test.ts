import fs from "fs"
import { runInNewContext } from "vm"
import { describe, expect, it } from "vitest"

// public/assets/bin/powerpoint-connector.js runs here as it is, with a pretend PowerPoint in place of Windows
const script = fs.readFileSync("public/assets/bin/powerpoint-connector.js", "utf8")

const refused = () => Object.assign(new Error("Call was rejected by callee"), { number: -2147418111 })
const list = <T>(items: () => T[]) => ({
    get Count() {
        return items().length
    },
    Item: (i: number) => items()[i - 1]
})

function pretend() {
    const pc = { isTyping: false, isRefusing: false, opened: [] as any[], copies: 0 }

    function presentation(name: string, isTimed: boolean, hasWindow: boolean) {
        let show: any = null
        const slides = [1, 2, 3].map((n) => ({ SlideID: n, SlideIndex: n, SlideShowTransition: { Hidden: 0, AdvanceOnTime: n === 3 && isTimed ? -1 : 0 }, TimeLine: { MainSequence: { Count: 0 } } }))
        const window = { View: { Slide: slides[0] }, Selection: { Type: 0 }, Activate: () => (pc.isTyping = true) }
        const made = {
            FullName: `C:\\${name}`,
            Name: name,
            Saved: -1,
            slides,
            Windows: list(() => (hasWindow ? [window] : [])),
            Slides: Object.assign(
                list(() => slides),
                { FindBySlideID: (id: number) => slides[id - 1] }
            ),
            SlideShowSettings: {
                LoopUntilStopped: 0,
                Run() {
                    const view = { State: 1, Slide: slides[0], CurrentShowPosition: 1, GetClickCount: () => 0, GetClickIndex: () => 0, GotoSlide: (i: number) => (view.Slide = slides[i - 1]), Next: () => view.GotoSlide(view.Slide.SlideIndex + 1), Exit: () => (show = null) }
                    show = { View: view, Active: 0, Activate() {} }
                    // PowerPoint comes to the front
                    pc.isTyping = false
                }
            },
            get SlideShowWindow() {
                if (pc.isRefusing) throw refused()
                if (!show) throw new Error("There is no slide show window")
                return show
            },
            get isPlaying() {
                return !!show
            },
            Close: () => pc.opened.splice(pc.opened.indexOf(made), 1)
        }
        return made
    }

    const app = {
        Version: "16.0",
        get Active() {
            return pc.isTyping ? -1 : 0
        },
        get ActiveWindow() {
            return pc.opened[0].Windows.Item(1)
        },
        Presentations: Object.assign(
            list(() => pc.opened),
            {
                Open() {
                    const copy = presentation(`copy${++pc.copies}.pptx`, true, false)
                    pc.opened.push(copy)
                    return copy
                }
            }
        ),
        ProtectedViewWindows: { Count: 0 }
    }

    /** each step is a command, or something that happens between two of them */
    function run(steps: (object | (() => void))[]) {
        const answers: any[] = []
        const left = [...steps]
        const next = () => {
            while (typeof left[0] === "function") (left.shift() as () => void)()
            return left.length
        }
        const files = { FileExists: () => true, FolderExists: () => true, GetAbsolutePathName: (a: string) => a, GetExtensionName: () => "pptx", GetSpecialFolder: () => "T:", GetTempName: () => "a.tmp", BuildPath: (a: string, b: string) => `${a}\\${b}`, CopyFile() {}, DeleteFile() {} }
        const shell = { RegRead: () => "x", RegWrite() {}, RegDelete() {} }

        runInNewContext(script, {
            ActiveXObject: function (name: string) {
                return name === "WScript.Shell" ? shell : name === "PowerPoint.Application" ? app : files
            },
            GetObject: () => ({ ExecQuery: () => ({ Count: 1 }) }),
            CollectGarbage() {},
            WScript: {
                // a long time passes: the connector gives up soon
                Sleep: () => clock.pass(1000),
                StdIn: {
                    get AtEndOfStream() {
                        return !next()
                    },
                    ReadLine: () => JSON.stringify(left.shift())
                },
                StdOut: { WriteLine: (line: string) => answers.push(JSON.parse(line)) }
            },
            Date: clock.Date
        })
        return answers
    }

    const clock = (() => {
        let now = 0
        return {
            pass: (ms: number) => (now += ms),
            Date: class {
                getTime = () => now
            }
        }
    })()

    /** the user has this file open in PowerPoint */
    const open = (isTimed: boolean) => {
        const theirs = presentation("sermon.pptx", isTimed, true)
        pc.opened.push(theirs)
        return theirs
    }

    return { pc, run, open }
}

const START = { command: "START", path: "C:\\sermon.pptx", mode: "screen", monitor: "" }
const STATE = { command: "STATE" }

describe("the connector", () => {
    it("leaves the focus in PowerPoint when a show starts again while the user types there", () => {
        const { pc, run, open } = pretend()
        open(false)
        const answers = run([START, () => (pc.isTyping = true), START])
        expect(answers[1]).toMatchObject({ running: true, theirs: true, typing: true })
        expect(pc.isTyping).toBe(true)
    })

    it("plays the saved file when the last slide of the user's one has a time, and never takes it off there", () => {
        const { run, open } = pretend()
        const theirs = open(true)
        const answers = run([START, STATE, () => expect(theirs.slides[2].SlideShowTransition.AdvanceOnTime).toBe(-1)])
        expect(answers[1]).toMatchObject({ running: true, theirs: false, opened: false, name: "copy1.pptx" })
    })

    it("goes over to the saved file when the last slide gets a time during the show", () => {
        const { run, open } = pretend()
        const theirs = open(false)
        const answers = run([START, { command: "NEXT" }, () => (theirs.slides[2].SlideShowTransition.AdvanceOnTime = -1), STATE, () => expect(theirs.isPlaying).toBe(false)])
        expect(answers[2]).toMatchObject({ running: true, theirs: false, position: 2 })
        expect(theirs.slides[2].SlideShowTransition.AdvanceOnTime).toBe(-1)
    })

    it("says busy, and not that the show is gone, while PowerPoint refuses", () => {
        const { pc, run } = pretend()
        const answers = run([START, () => (pc.isRefusing = true), STATE, { ...START, renew: true }, { command: "STOP" }, () => (pc.isRefusing = false), STATE, { command: "STOP" }])
        expect(answers.slice(1, 4).map((a) => a.error)).toEqual(["busy", "busy", "busy"])
        expect(answers[4]).toMatchObject({ running: true, position: 1, name: "copy1.pptx" })
        expect(answers[5].running).toBe(false)
        expect(pc.opened).toHaveLength(0)
    })
})
