const api = process.env.INTERNAL_API || 'http://127.0.0.1:8000'
export default {
  output:'standalone',
  skipTrailingSlashRedirect:true,
  devIndicators:false,
  async rewrites(){return [{source:'/api/:path*',destination:api+'/api/:path*'}]},
  async headers(){return [{source:'/:path*',headers:[{key:'X-Frame-Options',value:'DENY'},{key:'Referrer-Policy',value:'same-origin'}]}]}
}
