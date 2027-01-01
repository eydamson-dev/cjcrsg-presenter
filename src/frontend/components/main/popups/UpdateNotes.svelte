<script lang="ts">
    import { readNotes } from "../../../utils/checkForUpdates"
    import T from "../../helpers/T.svelte"

    export let changelog = ""

    $: notes = readNotes(changelog)
</script>

{#if notes.length}
    <div class="notes">
        <h3 class="title"><T id="about.changes" /></h3>
        <ul class="list">
            {#each notes as { text, bullet }}
                <li class="note" class:bullet>{text}</li>
            {/each}
        </ul>
    </div>
{/if}

<style>
    .notes {
        /* long lines do not make the window wider than it has to be */
        max-width: max(50vw, 720px);
        max-height: min(300px, 40vh);
        overflow-y: auto;

        padding: 16px 20px;
        background-color: var(--primary-darker);
        border-radius: 8px;
    }

    .title {
        color: var(--text);
        margin: 0 0 8px;
    }

    .list {
        margin: 0;
        padding: 0;
        line-height: 1.45;
    }

    .note {
        list-style: none;
        white-space: normal;
        overflow-wrap: anywhere;
    }
    .note.bullet {
        list-style: disc;
        margin-inline-start: 20px;
    }
</style>
