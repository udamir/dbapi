// Compatibility entry for callers of the previous build wrapper.
import('./build.mjs').catch(error=>{
  console.error(error)
  process.exitCode=1
})
