/* MealMinder local web server. C backend + static HTML/CSS/JS interface.
   Build on Windows: gcc -std=c11 -O2 server.c -o mealminder.exe -lws2_32
   Run: .\mealminder.exe  (open http://127.0.0.1:8080) */
#define _CRT_SECURE_NO_WARNINGS
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>
#ifdef _WIN32
#include <winsock2.h>
#include <ws2tcpip.h>
#include <direct.h>
#define make_dir _mkdir
typedef SOCKET socket_t;
#define close_socket closesocket
#else
#include <sys/types.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <unistd.h>
#include <sys/stat.h>
#define make_dir(p) mkdir(p,0700)
typedef int socket_t;
#define close_socket close
#endif

#define PORT 8080
#define MAX_REQ 16384
typedef struct { int id, prepared, sold; char name[48], date[11]; } Record;
typedef struct { int id; char name[48], unit[16], expiry[11]; double qty, reorder; } Ingredient;
static Record records[256]={{1,142,132,"Masala dosa","2026-12-02"},{2,128,119,"Idli sambar","2026-12-02"},{3,96,88,"Veg meals","2026-12-02"},{4,84,82,"Lemon rice","2026-12-02"},{5,70,59,"Paneer wrap","2026-12-02"},{6,142,135,"Masala dosa","2026-12-01"},{7,136,126,"Idli sambar","2026-12-01"},{8,94,81,"Veg meals","2026-12-01"},{9,78,71,"Lemon rice","2026-12-01"},{10,66,54,"Paneer wrap","2026-12-01"},{11,137,124,"Masala dosa","2026-11-30"},{12,132,116,"Idli sambar","2026-11-30"},{13,90,77,"Veg meals","2026-11-30"},{14,82,68,"Lemon rice","2026-11-30"},{15,62,51,"Paneer wrap","2026-11-30"}};
static int nr=15;
static Ingredient stock[]={{1,"Rice","kg","2026-12-18",18,10},{2,"Potatoes","kg","2026-12-04",6,8},{3,"Cooking oil","L","2027-01-12",12,5},{4,"Tomatoes","kg","2026-12-03",4,6},{5,"Paneer","kg","2026-12-05",3,4}};
static int ni=5;
static void send_response(socket_t s,const char *status,const char *type,const char *body){char h[512];int n=(int)strlen(body);snprintf(h,sizeof h,"HTTP/1.1 %s\r\nContent-Type: %s\r\nContent-Length: %d\r\nAccess-Control-Allow-Origin: *\r\nConnection: close\r\nCache-Control: no-store\r\n\r\n",status,type,n);send(s,h,(int)strlen(h),0);send(s,body,n,0);}
static void json_quote(char *out,size_t cap,const char *src){size_t n=0;if(cap)out[n++]='"';for(;*src&&n+3<cap;src++){if(*src=='"'||*src=='\\')out[n++]='\\';if((unsigned char)*src>=32)out[n++]=*src;}if(n+1<cap)out[n++]='"';if(cap)out[n]=0;}
static void json_data(char *out,size_t cap){size_t n=0; n+=(size_t)snprintf(out+n,cap-n,"{\"records\":[");for(int i=0;i<nr&&n<cap;i++){char name[110];json_quote(name,sizeof name,records[i].name);n+=(size_t)snprintf(out+n,cap-n,"%s{\"id\":%d,\"name\":%s,\"date\":\"%s\",\"prepared\":%d,\"sold\":%d}",i?",":"",records[i].id,name,records[i].date,records[i].prepared,records[i].sold);}n+=(size_t)snprintf(out+n,cap-n,"],\"ingredients\":[");for(int i=0;i<ni&&n<cap;i++){char name[110],unit[40];json_quote(name,sizeof name,stock[i].name);json_quote(unit,sizeof unit,stock[i].unit);n+=(size_t)snprintf(out+n,cap-n,"%s{\"id\":%d,\"name\":%s,\"unit\":%s,\"qty\":%.1f,\"reorder\":%.1f,\"expiry\":\"%s\"}",i?",":"",stock[i].id,name,unit,stock[i].qty,stock[i].reorder,stock[i].expiry);}snprintf(out+n,cap-n,"]}");}
static void persist(void){FILE*f=fopen("data/records.csv","w");if(f){for(int i=0;i<nr;i++)fprintf(f,"%d,%s,%s,%d,%d\n",records[i].id,records[i].name,records[i].date,records[i].prepared,records[i].sold);fclose(f);}f=fopen("data/ingredients.csv","w");if(f){for(int i=0;i<ni;i++)fprintf(f,"%d,%s,%s,%.2f,%.2f,%s\n",stock[i].id,stock[i].name,stock[i].unit,stock[i].qty,stock[i].reorder,stock[i].expiry);fclose(f);}}
static void load_saved(void){FILE*f=fopen("data/records.csv","r");if(f){char line[200];nr=0;while(nr<256&&fgets(line,sizeof line,f)){Record r;if(sscanf(line,"%d,%47[^,],%10[^,],%d,%d",&r.id,r.name,r.date,&r.prepared,&r.sold)==5&&r.prepared>=r.sold&&r.sold>=0)records[nr++]=r;}fclose(f);}f=fopen("data/ingredients.csv","r");if(f){char line[200];ni=0;while(ni<64&&fgets(line,sizeof line,f)){Ingredient g;if(sscanf(line,"%d,%47[^,],%15[^,],%lf,%lf,%10s",&g.id,g.name,g.unit,&g.qty,&g.reorder,g.expiry)==6)stock[ni++]=g;}fclose(f);}}
static void handle(socket_t s){char req[MAX_REQ+1]={0};int got=recv(s,req,MAX_REQ,0);if(got<=0)return;char method[8]={0},path[256]={0};sscanf(req,"%7s %255s",method,path);char *body=strstr(req,"\r\n\r\n");body=body?body+4:"";
 if(!strcmp(path,"/api/data")){char out[24000];json_data(out,sizeof out);send_response(s,"200 OK","application/json; charset=utf-8",out);return;}
 if(!strcmp(method,"POST")&&!strcmp(path,"/api/record")){Record r={0};if(nr<256&&sscanf(body,"{\"name\":\"%47[^\"]\",\"date\":\"%10[^\"]\",\"prepared\":%d,\"sold\":%d}",r.name,r.date,&r.prepared,&r.sold)==4&&r.prepared>=r.sold&&r.sold>=0){r.id=nr+1;records[nr++]=r;persist();send_response(s,"201 Created","application/json","{\"ok\":true}");}else send_response(s,"400 Bad Request","application/json","{\"ok\":false,\"error\":\"Check item, date and quantities. Sold cannot exceed prepared.\"}");return;}
 if(!strcmp(method,"POST")&&!strcmp(path,"/api/ingredient")){Ingredient g={0};if(ni<64&&sscanf(body,"{\"name\":\"%47[^\"]\",\"unit\":\"%15[^\"]\",\"qty\":%lf,\"reorder\":%lf,\"expiry\":\"%10[^\"]\"}",g.name,g.unit,&g.qty,&g.reorder,g.expiry)==5){g.id=ni+1;stock[ni++]=g;persist();send_response(s,"201 Created","application/json","{\"ok\":true}");}else send_response(s,"400 Bad Request","application/json","{\"ok\":false}");return;}
 const char *file=!strcmp(path,"/")?"index.html":!strcmp(path,"/styles.css")?"styles.css":!strcmp(path,"/app.js")?"app.js":NULL;if(file){FILE*f=fopen(file,"rb");if(!f){send_response(s,"404 Not Found","text/plain","Run from the mealminder-web folder.");return;}const char*type=strstr(file,".css")?"text/css":"text/html";if(strstr(file,".js"))type="application/javascript";char data[24000];size_t n=fread(data,1,sizeof(data)-1,f);data[n]=0;fclose(f);send_response(s,"200 OK",type,data);return;}send_response(s,"404 Not Found","application/json","{\"error\":\"Not found\"}");}
int main(void){
#ifdef _WIN32
 WSADATA w; if(WSAStartup(MAKEWORD(2,2),&w)){puts("Winsock startup failed.");return 1;}
#endif
 make_dir("data");load_saved();socket_t server=socket(AF_INET,SOCK_STREAM,0);if(server<0){puts("Could not create server socket.");return 1;}int yes=1;setsockopt(server,SOL_SOCKET,SO_REUSEADDR,(const char*)&yes,sizeof yes);struct sockaddr_in addr;memset(&addr,0,sizeof addr);addr.sin_family=AF_INET;addr.sin_addr.s_addr=htonl(INADDR_LOOPBACK);addr.sin_port=htons(PORT);if(bind(server,(struct sockaddr*)&addr,sizeof addr)<0||listen(server,12)<0){puts("Port 8080 is unavailable.");return 1;}puts("MealMinder is running at http://127.0.0.1:8080 — press Ctrl+C to stop.");for(;;){socket_t client=accept(server,NULL,NULL);if(client>=0){handle(client);close_socket(client);}}
}

