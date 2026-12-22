export default (ctx) => ({
    map: ctx.options.map,
    plugins: {
        'postcss-import': { path: 'assets/css' },
        'postcss-nested': {},
        // No fallbacks for browsers without CSS variables: the design needs them
        'postcss-preset-env': { features: { 'custom-properties': false } },
        cssnano: { preset: 'default' },
    }
})