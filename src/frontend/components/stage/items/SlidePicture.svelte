<script lang="ts">
    import { encodeFilePath } from "../../helpers/media"

    export let picture: string
</script>

{#if picture}
    <img class="slidePicture" src={encodeFilePath(picture)} alt="" draggable="false" />
{/if}

<style>
    .slidePicture {
        position: absolute;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        object-fit: contain;
    }
</style>
