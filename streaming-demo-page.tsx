export default function StreamingDemo() {
    return (
        <div className="min-h-screen bg-gradient-to-b from-gray-900 via-gray-800 to-gray-900 text-white">
            {/* Header */}
            <div className="container mx-auto px-4 py-12">
                <div className="max-w-6xl mx-auto">
                    {/* Title Section */}
                    <div className="mb-12 text-center">
                        <h1 className="text-5xl font-bold mb-4 bg-gradient-to-r from-purple-400 to-pink-600 bg-clip-text text-transparent">
                            HLS ABR Streaming Pipeline
                        </h1>
                        <p className="text-xl text-gray-300 max-w-3xl mx-auto">
                            Production-grade video streaming with adaptive bitrate delivery, CDN distribution, and real-time quality-of-experience monitoring
                        </p>
                    </div>

                    {/* Tech Stack Tags */}
                    <div className="flex flex-wrap gap-2 justify-center mb-12">
                        {['AWS Lambda', 'CloudFront', 'DynamoDB', 'FFmpeg', 'HLS', 'API Gateway', 'S3', 'TypeScript'].map(tech => (
                            <span
                                key={tech}
                                className="px-4 py-2 bg-gray-800 rounded-full text-sm font-medium border border-gray-700 hover:border-purple-500 transition-colors"
                            >
                                {tech}
                            </span>
                        ))}
                    </div>

                    {/* Video Player Section */}
                    <section className="mb-16">
                        <div className="bg-gray-800 rounded-2xl p-8 shadow-2xl border border-gray-700">
                            <div className="flex items-center gap-3 mb-6">
                                <div className="w-12 h-12 bg-gradient-to-br from-purple-500 to-pink-600 rounded-lg flex items-center justify-center">
                                    <svg className="w-6 h-6 text-white" fill="currentColor" viewBox="0 0 20 20">
                                        <path d="M6.3 2.841A1.5 1.5 0 004 4.11V15.89a1.5 1.5 0 002.3 1.269l9.344-5.89a1.5 1.5 0 000-2.538L6.3 2.84z" />
                                    </svg>
                                </div>
                                <div>
                                    <h2 className="text-3xl font-bold">Video Player</h2>
                                    <p className="text-gray-400">Adaptive bitrate streaming with quality switching</p>
                                </div>
                            </div>

                            <div className="bg-gray-900 rounded-xl overflow-hidden shadow-inner">
                                <iframe
                                    src="https://deq1nbsjlmzhy.cloudfront.net/player.html"
                                    className="w-full h-[700px]"
                                    style={{ border: 'none' }}
                                    title="HLS Video Player"
                                />
                            </div>

                            <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                                <div className="bg-gray-900 rounded-lg p-4 border border-gray-700">
                                    <div className="text-purple-400 font-semibold mb-1">⚡ TTFF</div>
                                    <div className="text-gray-300">Sub-2s time to first frame</div>
                                </div>
                                <div className="bg-gray-900 rounded-lg p-4 border border-gray-700">
                                    <div className="text-purple-400 font-semibold mb-1">🎬 ABR</div>
                                    <div className="text-gray-300">3 quality levels (1080p/720p/480p)</div>
                                </div>
                                <div className="bg-gray-900 rounded-lg p-4 border border-gray-700">
                                    <div className="text-purple-400 font-semibold mb-1">📡 Beaconing</div>
                                    <div className="text-gray-300">Real-time QoE event tracking</div>
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* Operations Dashboard Section */}
                    <section className="mb-16">
                        <div className="bg-gray-800 rounded-2xl p-8 shadow-2xl border border-gray-700">
                            <div className="flex items-center gap-3 mb-6">
                                <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-cyan-600 rounded-lg flex items-center justify-center">
                                    <svg className="w-6 h-6 text-white" fill="currentColor" viewBox="0 0 20 20">
                                        <path d="M2 11a1 1 0 011-1h2a1 1 0 011 1v5a1 1 0 01-1 1H3a1 1 0 01-1-1v-5zM8 7a1 1 0 011-1h2a1 1 0 011 1v9a1 1 0 01-1 1H9a1 1 0 01-1-1V7zM14 4a1 1 0 011-1h2a1 1 0 011 1v12a1 1 0 01-1 1h-2a1 1 0 01-1-1V4z" />
                                    </svg>
                                </div>
                                <div>
                                    <h2 className="text-3xl font-bold">Operations Dashboard</h2>
                                    <p className="text-gray-400">Real-time stream health monitoring</p>
                                </div>
                            </div>

                            <div className="bg-gray-900 rounded-xl overflow-hidden shadow-inner">
                                <iframe
                                    src="https://deq1nbsjlmzhy.cloudfront.net/dashboard.html"
                                    className="w-full h-[900px]"
                                    style={{ border: 'none' }}
                                    title="QoE Dashboard"
                                />
                            </div>

                            <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                                <div className="bg-gray-900 rounded-lg p-4 border border-gray-700">
                                    <div className="text-cyan-400 font-semibold mb-1">🎯 Metrics</div>
                                    <div className="text-gray-300">TTFF, rebuffer rate, error tracking, rendition distribution</div>
                                </div>
                                <div className="bg-gray-900 rounded-lg p-4 border border-gray-700">
                                    <div className="text-cyan-400 font-semibold mb-1">🔄 Auto-refresh</div>
                                    <div className="text-gray-300">Updates every 10 seconds with latest stream data</div>
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* Architecture Overview */}
                    <section className="mb-16">
                        <div className="bg-gray-800 rounded-2xl p-8 shadow-2xl border border-gray-700">
                            <h2 className="text-3xl font-bold mb-6">Architecture</h2>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                {/* Encoding */}
                                <div className="bg-gray-900 rounded-lg p-6 border border-gray-700">
                                    <h3 className="text-xl font-bold text-purple-400 mb-3">🎥 Encoding & Packaging</h3>
                                    <ul className="space-y-2 text-gray-300">
                                        <li>• FFmpeg for HLS ABR ladder creation</li>
                                        <li>• 4-second segment size for low latency</li>
                                        <li>• VOD playlist type for on-demand delivery</li>
                                    </ul>
                                </div>

                                {/* CDN */}
                                <div className="bg-gray-900 rounded-lg p-6 border border-gray-700">
                                    <h3 className="text-xl font-bold text-blue-400 mb-3">🌐 CDN & Delivery</h3>
                                    <ul className="space-y-2 text-gray-300">
                                        <li>• S3 for origin storage</li>
                                        <li>• CloudFront with OAC for secure delivery</li>
                                        <li>• Global edge caching for low latency</li>
                                    </ul>
                                </div>

                                {/* Backend */}
                                <div className="bg-gray-900 rounded-lg p-6 border border-gray-700">
                                    <h3 className="text-xl font-bold text-green-400 mb-3">⚡ Serverless Backend</h3>
                                    <ul className="space-y-2 text-gray-300">
                                        <li>• API Gateway for RESTful endpoints</li>
                                        <li>• Lambda for beacon processing & stats</li>
                                        <li>• DynamoDB with TTL for time-series data</li>
                                    </ul>
                                </div>

                                {/* Observability */}
                                <div className="bg-gray-900 rounded-lg p-6 border border-gray-700">
                                    <h3 className="text-xl font-bold text-yellow-400 mb-3">📊 Observability</h3>
                                    <ul className="space-y-2 text-gray-300">
                                        <li>• Real-time QoE event beaconing</li>
                                        <li>• Health indicator (green/yellow/red)</li>
                                        <li>• Metrics aggregation over 5-minute window</li>
                                    </ul>
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* Key Features */}
                    <section className="mb-12">
                        <div className="bg-gradient-to-r from-purple-900/50 to-pink-900/50 rounded-2xl p-8 border border-purple-700/50">
                            <h2 className="text-3xl font-bold mb-6">Key Highlights</h2>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div className="flex items-start gap-3">
                                    <div className="text-2xl">✨</div>
                                    <div>
                                        <div className="font-semibold text-purple-300">Production-Grade Pipeline</div>
                                        <div className="text-gray-300 text-sm">Same architecture used by Netflix, Disney+, and FOX Sports</div>
                                    </div>
                                </div>
                                <div className="flex items-start gap-3">
                                    <div className="text-2xl">💰</div>
                                    <div>
                                        <div className="font-semibold text-purple-300">Cost-Optimized</div>
                                        <div className="text-gray-300 text-sm">Runs on AWS Free Tier (~$0-2/month)</div>
                                    </div>
                                </div>
                                <div className="flex items-start gap-3">
                                    <div className="text-2xl">🚀</div>
                                    <div>
                                        <div className="font-semibold text-purple-300">Serverless & Scalable</div>
                                        <div className="text-gray-300 text-sm">Auto-scales from 1 to 1M concurrent viewers</div>
                                    </div>
                                </div>
                                <div className="flex items-start gap-3">
                                    <div className="text-2xl">🔒</div>
                                    <div>
                                        <div className="font-semibold text-purple-300">Security Best Practices</div>
                                        <div className="text-gray-300 text-sm">CloudFront OAC, CORS configuration, IAM roles</div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </section>

                    {/* Footer */}
                    <div className="text-center text-gray-400 text-sm">
                        <p>Built with AWS serverless services • Open for collaboration</p>
                    </div>
                </div>
            </div>
        </div>
    )
}
