<script lang="ts">
    import { createEventDispatcher } from "svelte"
    import { dictionary, outputs, styles, templates } from "../../stores"
    import { translateText } from "../../utils/language"
    import TemplateSlide from "../drawer/pages/TemplateSlide.svelte"
    import Icon from "../helpers/Icon.svelte"
    import { getResolution } from "../helpers/output"
    import T from "../helpers/T.svelte"

    // the template in use: a click chooses another one, and the pencil edits it

    export let templateId: string
    /** no other template can be chosen */
    export let disabled = false
    export let canEdit = true
    /** the key of the text above it, when its row has no name in front */
    export let label = ""

    const dispatch = createEventDispatcher<{ choose: void; edit: void }>()

    $: template = $templates[templateId]
    // a template that is removed has no name
    $: name = !templateId ? translateText("main.none", $dictionary) : template ? template.name || translateText("main.unnamed", $dictionary) : "—"

    const WIDTH = 44
    const HEIGHT = 26
    $: resolution = getResolution(null, { $outputs, $styles })
    $: pictureWidth = Math.min(WIDTH, (HEIGHT * resolution.width) / resolution.height)
</script>

<div class="templateButton">
    {#if label}<span class="label"><T id={label} /></span>{/if}
    <div class="frame">
        <button type="button" class="choose" data-title={name} {disabled} on:mousedown|preventDefault on:click={() => dispatch("choose")}>
            {#if template}
                <span class="picture">
                    <span class="slide" style="width: {pictureWidth}px;">
                        {#key templateId}
                            <TemplateSlide {templateId} {template} preview />
                        {/key}
                    </span>
                </span>
            {/if}
            <span class="name">{name}</span>
            <i />
        </button>
        <!-- it keeps its place without a template: the tools beside it never move under the mouse -->
        <button type="button" class="pencil" disabled={!template || !canEdit} data-title={translateText("titlebar.edit", $dictionary)} aria-label={translateText("titlebar.edit", $dictionary)} on:mousedown|preventDefault on:click={() => dispatch("edit")}>
            <Icon id="edit" size={0.9} />
        </button>
    </div>
</div>

<style>
    .templateButton {
        display: flex;
        flex-direction: column;
        flex-shrink: 0;
        gap: 3px;
    }

    .label {
        font-size: 0.72em;
        opacity: 0.8;
    }

    .frame {
        display: flex;
        width: max-content;
        height: 32px;
        overflow: hidden;

        background-color: var(--primary-darkest);
        border: 1px solid var(--primary-lighter);
        border-radius: 4px;
    }

    .choose,
    .pencil {
        display: flex;
        align-items: center;
        height: 100%;

        font: inherit;
        font-size: 0.9em;
        color: var(--text);
        background: none;
        border: none;
        cursor: pointer;
    }
    .choose:hover:not(:disabled),
    .pencil:hover:not(:disabled) {
        background-color: var(--hover);
    }
    .choose:disabled {
        opacity: 0.5;
        cursor: default;
    }

    .pencil:disabled {
        cursor: default;
    }
    .pencil:disabled :global(svg) {
        opacity: 0.3;
    }

    .choose {
        gap: 7px;
        width: 188px;
        padding: 0 8px 0 3px;
    }
    .pencil {
        justify-content: center;
        width: 31px;
        padding: 0;
        border-inline-start: 1px solid var(--primary-lighter);
    }

    .picture {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
        width: 44px;
        height: 26px;
        overflow: hidden;
        pointer-events: none;
    }
    .slide {
        display: block;
    }

    .name {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-align: start;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .name:first-child {
        padding-inline-start: 6px;
    }
    i {
        flex-shrink: 0;
        border: 4px solid transparent;
        border-top: 5px solid var(--text);
        border-bottom: none;
        opacity: 0.7;
    }

    @media screen and (max-width: 1150px), (max-height: 720px) {
        .label {
            display: none;
        }
        .choose {
            width: 140px;
        }
    }
</style>
