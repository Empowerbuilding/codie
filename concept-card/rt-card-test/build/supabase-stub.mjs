
  export const uploads = [] // every upload: { name, fileName, size }
  export const inserts = [] // every row handed in for saving, written down when the attempt is over
  export const updates = [] // every change handed in for a row: { changes, column, value }
  export const library = {
    rows: [], // the rows the Library page lists
    byId: {}, // the rows a saved card is opened from, by id
    jobs: {}, // the rows handed to the Inkscape worker, by id, as the worker leaves them
    jobAnswer: { status: 'done', cardUrl: 'https://example.com/storage/inkscape-card.png' }, // what "the worker" writes into a job
    refuseInserts: false, // when true, saving a row is refused
    holdInsert: null, // a promise; while it is pending a row is not saved yet
  }

  // A query on the renders table. It can be waited for at any point. Every filter given with eq() is applied then.
  const select = () => {
    const filters = []
    const query = {
      eq(column, value) {
        filters.push([column, value])
        return query
      },
      order() {
        return query
      },
      async maybeSingle() {
        return { data: library.byId[filters[0][1]] || library.jobs[filters[0][1]] || null, error: null }
      },
      then(resolve, reject) {
        const rows = library.rows.filter((row) => filters.every(([column, value]) => row[column] === value))
        return Promise.resolve({ data: rows, error: null }).then(resolve, reject)
      },
    }
    return query
  }

  export const supabase = {
    storage: {
      from: () => ({
        async upload(name, file) {
          uploads.push({ name, fileName: file.name, size: file.size, text: await file.text() })
          return { data: { path: name }, error: null }
        },
        getPublicUrl: (path) => ({ data: { publicUrl: 'https://example.com/storage/' + path } }),
      }),
    },
    from: () => ({
      // Saving a row: refused when the test says so, held back while the test asks for that
      insert(rows) {
        const [row] = Array.isArray(rows) ? rows : [rows]
        const save = async () => {
          if (library.holdInsert) await library.holdInsert
          inserts.push(row) // written down once the attempt is over
          if (row.metadata && row.metadata.status === 'queued') {
            // A job for the Inkscape worker: it gets a number of its own, and "the worker" answers at once
            const id = 'render-job-' + (Object.keys(library.jobs).length + 1)
            library.jobs[id] = { id, metadata: Object.assign({}, row.metadata, library.jobAnswer) }
            return { data: [{ ...row, id }], error: null }
          }
          if (library.refuseInserts) return { data: null, error: { message: 'refused by the stand-in' } }
          return { data: [{ ...row, id: 'saved-card-1' }], error: null }
        }
        return { select: save }
      },
      select,
      update(changes) {
        return {
          async eq(column, value) {
            updates.push({ changes, column, value })
            return { error: null }
          },
        }
      },
    }),
  }
