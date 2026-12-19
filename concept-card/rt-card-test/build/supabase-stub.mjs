
  export const uploads = []
  export const supabase = {
    storage: {
      from: () => ({
        async upload(name, file) {
          uploads.push({ name, fileName: file.name })
          return { data: { path: name }, error: null }
        },
        getPublicUrl: (path) => ({ data: { publicUrl: 'https://example.com/storage/' + path } }),
      }),
    },
  }
