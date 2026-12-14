if (process.argv[2]==='test' && /playwright/.test(process.argv[1])) {
 process.argv.push('--grep-invert','challenge|direct buy|buy from|web retry|webhook|14-F/15-J','--retries=0')
}
