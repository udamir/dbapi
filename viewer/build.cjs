// Build the offline viewer.
import('./build.mjs').catch(error=>{
  console.error(error)
  process.exitCode=1
})
