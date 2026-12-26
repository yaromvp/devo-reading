# Room / WorkManager: R8 full mode strips reflective no-arg constructors otherwise
-keep class * extends androidx.room.RoomDatabase {
  <init>();
}
-keep class * extends androidx.work.InputMerger {
  <init>();
}
-keep class * extends androidx.work.ListenableWorker {
  public <init>(android.content.Context, androidx.work.WorkerParameters);
}

# Preserve Fósi background worker and receiver invoked by Android/WorkManager via reflection
-keep class com.readingdevo.fosiicon.FosiIconWorker {
  public <init>(android.content.Context, androidx.work.WorkerParameters);
}
-keep class com.readingdevo.fosiicon.FosiIconReceiver {
  public <init>();
}
