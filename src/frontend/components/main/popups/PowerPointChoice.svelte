<script lang="ts">
    import { createEventDispatcher, onMount } from "svelte"
    import { Main } from "../../../../types/IPC/Main"
    import { requestMain, sendMain } from "../../../IPC/main"
    import { activePopup } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import MaterialButton from "../../inputs/MaterialButton.svelte"

    // a dropped file is already chosen, so it has no PDF ways
    export let showPdf = false

    const dispatch = createEventDispatcher<{ play: void; convert: void }>()

    // only "false" greys the button: the answer can be late
    let installed: boolean | undefined
    onMount(() => {
        requestMain(Main.POWERPOINT_CHECK, undefined, (a) => (installed = a?.installed))
    })

    function convertToPdf() {
        sendMain(Main.PPT_TO_PDF)
        activePopup.set(null)
    }
    function onlineConvert() {
        sendMain(Main.URL, "https://www.ilovepdf.com/powerpoint_to_pdf")
        activePopup.set(null)
    }
</script>

<p class="question">{translateText("powerpoint.question")}</p>

<div class="choices">
    <MaterialButton variant="outlined" style="justify-content: start;min-height: 96px;padding: 10px 20px;gap: 30px;white-space: normal;text-align: left;font-weight: normal;" disabled={installed === false} on:click={() => dispatch("play")}>
        <img src="./import-logos/powerpoint.webp" alt="" draggable={false} />

        <div class="text">
            <p class="name">{translateText("powerpoint.play")}</p>
            <span>{translateText("powerpoint.play_info")}</span>
            {#if installed === false}
                <span>{translateText("powerpoint.needs_powerpoint")}</span>
            {/if}
        </div>
    </MaterialButton>

    <MaterialButton variant="outlined" style="justify-content: start;min-height: 96px;padding: 10px 20px;gap: 30px;white-space: normal;text-align: left;font-weight: normal;" on:click={() => dispatch("convert")}>
        <img src="./icon.png" alt="" draggable={false} />

        <div class="text">
            <p class="name">{translateText("powerpoint.convert")}</p>
            <span>{translateText("powerpoint.convert_info")}</span>
        </div>
    </MaterialButton>
</div>

{#if showPdf}
    <div class="pictures">
        <span>{translateText("powerpoint.pictures")}</span>
        <MaterialButton variant="outlined" style="padding: 6px 12px;font-weight: normal;" title="powerpoint.pdf_info" on:click={convertToPdf}>PDF</MaterialButton>
        <MaterialButton variant="outlined" style="padding: 6px 12px;font-weight: normal;" title="powerpoint.pdf_online_info" on:click={onlineConvert}>PDF (Online)</MaterialButton>
    </div>
{/if}

<style>
    .question {
        font-size: 1.1em;
        margin-bottom: 8px;
    }

    .choices {
        display: flex;
        flex-direction: column;
        gap: 5px;
    }

    img {
        width: 60px;
        height: 60px;
        object-fit: contain;
        flex-shrink: 0;
    }

    .text {
        display: flex;
        flex-direction: column;
        align-items: start;
        /* one sentence a line */
        white-space: pre-line;
    }
    .name {
        font-size: 1.15em;
        font-weight: bold;
        margin-bottom: 5px;
    }
    .text span {
        opacity: 0.7;
    }

    .pictures {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 10px;
        margin-top: 15px;
    }
    .pictures span {
        opacity: 0.7;
    }
</style>
