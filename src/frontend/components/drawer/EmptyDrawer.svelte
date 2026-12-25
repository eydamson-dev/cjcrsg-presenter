<script lang="ts">
    import T from "../helpers/T.svelte"
    import MaterialButton from "../inputs/MaterialButton.svelte"
    import Center from "../system/Center.svelte"

    // what an empty tab is for, and the button that fills it

    export let title: string
    export let tip: string
    export let button: string
    export let disabled = false
</script>

<Center class="emptyDrawer">
    <p><T id={title} /></p>
    <p class="tip"><T id={tip} /></p>
    <MaterialButton variant="contained" icon="add" style="margin-top: 14px;padding: 9px 18px;" {disabled} on:click>
        <T id={button} />
    </MaterialButton>
</Center>

<style>
    /* the content could still be loading */
    :global(.emptyDrawer) {
        animation: appear 0.2s 0.5s both;
    }
    @keyframes appear {
        from {
            opacity: 0;
        }
    }

    p {
        overflow: initial;
        white-space: normal;
        text-align: center;
    }

    .tip {
        margin-top: 4px;
        font-size: 0.9em;
        opacity: 0.7;
    }
</style>
