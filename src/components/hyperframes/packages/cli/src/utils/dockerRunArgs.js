export function buildDockerRunArgs(input) {
    const { imageTag, projectDir, outputDir, outputFilename, options } = input;
    return [
        "run",
        "--rm",
        "--platform",
        "linux/amd64",
        "--shm-size=2g",
        // GPU encoding requires host GPU passthrough.
        ...(options.gpu ? ["--gpus", "all"] : []),
        "-v",
        `${projectDir}:/project:ro`,
        "-v",
        `${outputDir}:/output`,
        imageTag,
        "/project",
        "--output",
        `/output/${outputFilename}`,
        "--fps",
        String(options.fps),
        "--quality",
        options.quality,
        "--format",
        options.format,
        "--workers",
        String(options.workers),
        ...(options.crf != null ? ["--crf", String(options.crf)] : []),
        ...(options.videoBitrate ? ["--video-bitrate", options.videoBitrate] : []),
        ...(options.quiet ? ["--quiet"] : []),
        ...(options.gpu ? ["--gpu"] : []),
        ...(options.hdr ? ["--hdr"] : []),
    ];
}
